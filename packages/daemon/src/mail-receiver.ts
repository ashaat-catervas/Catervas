/*
 * The receiving program Catervas places in a person's own Cloudflare account for email with a workspace's own
 * domains (owner, 5 December 2026). It is one Worker for each workspace and account, with one Durable Object, the
 * workspace's mailbox, which keeps its own small SQLite database.
 *
 * How an email travels: Cloudflare's Email Routing hands each email for an alias to the Worker's `email` handler at
 * once, by a rule Catervas made for that alias. The handler gives the email's raw bytes to the mailbox, which keeps
 * them and tells every Catervas connected to it, over a WebSocket, that an email arrived. Catervas then fetches the
 * email, keeps it in the workspace's own database, and deletes it from the mailbox. While no Catervas is connected,
 * the mailbox keeps the email until one connects and asks for what is waiting.
 *
 * Where Catervas cannot keep a connection open, as in Catervas Cloud, which has no part that runs all the time, the
 * program also sends a short notice of each new email to an address of that Catervas (CATERVAS_PUSH_URL), with the
 * same secret (owner, 6 December 2026). Only the notice is sent, never the email: the email waits in the mailbox until
 * Catervas fetches and deletes it, so a notice that fails to arrive loses nothing, and Catervas collects the email the
 * next time it looks.
 *
 * The program never reads the email itself: Cloudflare's free plan allows little processing time, so the daemon
 * reads it (mail-parse.ts). An email is kept in pieces of at most 1 MiB, because a Durable Object's row is at most
 * 8 MB and an email can be 25 MiB. Every request needs the workspace's own secret, CATERVAS_KEY, which only that
 * workspace's Catervas holds.
 *
 * The source is plain JavaScript with no imports, so that the tests can run it in Node with a stand-in Durable
 * Object, and so that Catervas uploads it as it is.
 */

/** Changed whenever the source changes, so that Catervas uploads it again to accounts that have an older one. */
export const RECEIVER_VERSION = 2;

/** The name of the Durable Object class, created once with its SQLite storage by the first upload. */
export const RECEIVER_CLASS = "Mailbox";

/** Cloudflare's compatibility date for the program. */
const COMPATIBILITY_DATE = "2026-06-01";

export const RECEIVER_SOURCE = String.raw`// Catervas: the receiving program of a workspace's own email domains. Catervas placed it here and updates it.
const MOST = 25 * 1024 * 1024;
const PIECE = 1024 * 1024;
const VERSION = __VERSION__;

function allowed(request, env) {
  const given = request.headers.get("authorization") || "";
  const wanted = "Bearer " + (env.CATERVAS_KEY || "");
  if (!env.CATERVAS_KEY || given.length !== wanted.length) return false;
  let differ = 0;
  for (let i = 0; i < given.length; i++) differ |= given.charCodeAt(i) ^ wanted.charCodeAt(i);
  return differ === 0;
}

function mailbox(env) {
  return env.MAILBOX.get(env.MAILBOX.idFromName("mailbox"));
}

export default {
  async fetch(request, env) {
    if (!allowed(request, env)) return new Response("Not allowed.", { status: 401 });
    return mailbox(env).fetch(request);
  },
  async email(message, env, ctx) {
    if (message.rawSize > MOST) {
      message.setReject("This email is larger than 25 MB.");
      return;
    }
    const raw = await new Response(message.raw).arrayBuffer();
    const answer = await mailbox(env).fetch("https://mailbox/arrived", {
      method: "POST",
      headers: { "x-to": String(message.to || ""), "x-from": String(message.from || "") },
      body: raw,
    });
    // Thrown, so that Cloudflare does not accept an email the mailbox could not keep.
    if (!answer.ok) throw new Error("The mailbox could not keep this email.");
    // Where Catervas asked for it, a notice of the new email goes to Catervas at once. The email is kept already, so a
    // notice that fails is only late: Catervas collects what waits the next time it looks.
    if (env.CATERVAS_PUSH_URL) {
      const notice = await answer.text();
      const sent = fetch(env.CATERVAS_PUSH_URL, {
        method: "POST",
        headers: { authorization: "Bearer " + env.CATERVAS_KEY, "content-type": "application/json" },
        body: notice,
      }).then(
        () => undefined,
        () => undefined,
      );
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(sent);
      else await sent;
    }
  },
};

export class Mailbox {
  constructor(state, env) {
    this.state = state;
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS mail (id TEXT PRIMARY KEY, at INTEGER NOT NULL, rcpt TEXT NOT NULL, sender TEXT NOT NULL, size INTEGER NOT NULL, pieces INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS piece (id TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (id, n))");
    // Catervas's ping is answered without waking the mailbox, so that a quiet mailbox costs nothing.
    if (typeof state.setWebSocketAutoResponse === "function" && typeof WebSocketRequestResponsePair === "function") {
      state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/arrived" && request.method === "POST") return this.arrived(request);
    if (path === "/socket") {
      if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket") return new Response("Expected a WebSocket.", { status: 426 });
      const pair = new WebSocketPair();
      this.state.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (path === "/version") return Response.json({ version: VERSION });
    if (path === "/mail" && request.method === "GET") {
      const rows = this.sql.exec("SELECT id, at, rcpt, sender, size FROM mail ORDER BY at").toArray();
      return Response.json(rows.map((row) => ({ id: row.id, at: row.at, to: row.rcpt, from: row.sender, size: row.size })));
    }
    const one = path.match(/^\/mail\/([A-Za-z0-9-]{1,64})$/);
    if (one && request.method === "GET") {
      const head = this.sql.exec("SELECT id, at, rcpt, sender, size, pieces FROM mail WHERE id = ?", one[1]).toArray()[0];
      if (!head) return new Response("No such email.", { status: 404 });
      const bytes = new Uint8Array(head.size);
      let at = 0;
      for (const row of this.sql.exec("SELECT data FROM piece WHERE id = ? ORDER BY n", one[1])) {
        const part = new Uint8Array(row.data);
        bytes.set(part, at);
        at += part.byteLength;
      }
      return new Response(bytes, {
        headers: { "content-type": "message/rfc822", "x-to": head.rcpt, "x-from": head.sender, "x-at": String(head.at) },
      });
    }
    if (one && request.method === "DELETE") {
      this.sql.exec("DELETE FROM piece WHERE id = ?", one[1]);
      this.sql.exec("DELETE FROM mail WHERE id = ?", one[1]);
      return new Response(null, { status: 204 });
    }
    return new Response("Not found.", { status: 404 });
  }

  async arrived(request) {
    const raw = new Uint8Array(await request.arrayBuffer());
    if (raw.byteLength > MOST) return new Response("Too large.", { status: 413 });
    const id = crypto.randomUUID();
    const at = Date.now();
    const pieces = Math.max(1, Math.ceil(raw.byteLength / PIECE));
    for (let n = 0; n < pieces; n++) {
      this.sql.exec("INSERT INTO piece (id, n, data) VALUES (?, ?, ?)", id, n, raw.slice(n * PIECE, (n + 1) * PIECE).buffer);
    }
    const to = (request.headers.get("x-to") || "").toLowerCase();
    const from = request.headers.get("x-from") || "";
    this.sql.exec("INSERT INTO mail (id, at, rcpt, sender, size, pieces) VALUES (?, ?, ?, ?, ?, ?)", id, at, to, from, raw.byteLength, pieces);
    const notice = JSON.stringify({ type: "new", id: id, at: at, to: to });
    for (const socket of this.state.getWebSockets()) {
      try {
        socket.send(notice);
      } catch (error) {
        // A socket that closed meanwhile; its Catervas asks for what waits when it connects again.
      }
    }
    return new Response(notice, { status: 201, headers: { "content-type": "application/json" } });
  }

  webSocketMessage(socket, message) {
    if (message === "ping") socket.send("pong");
  }

  webSocketClose(socket, code) {
    try {
      socket.close(code === 1005 ? 1000 : code, "Closed.");
    } catch (error) {
      // Already closed.
    }
  }
}
`.replace("__VERSION__", String(RECEIVER_VERSION));

/**
 * What Catervas uploads to Cloudflare: the source, and the metadata that binds the mailbox and the secret. The first
 * upload creates the Durable Object class with SQLite storage; a later one, for a new version, leaves it as it is.
 * With a push address, the program also sends a notice of each new email there (Catervas Cloud).
 */
export function receiverUpload(key: string, first: boolean, push: string | null = null): { source: string; metadata: Record<string, unknown> } {
  return {
    source: RECEIVER_SOURCE,
    metadata: {
      main_module: "receiver.js",
      compatibility_date: COMPATIBILITY_DATE,
      bindings: [
        { type: "durable_object_namespace", name: "MAILBOX", class_name: RECEIVER_CLASS },
        { type: "secret_text", name: "CATERVAS_KEY", text: key },
        ...(push ? [{ type: "plain_text", name: "CATERVAS_PUSH_URL", text: push }] : []),
      ],
      ...(first && { migrations: { new_tag: "v1", new_sqlite_classes: [RECEIVER_CLASS] } }),
      tags: ["catervas-mail"],
    },
  };
}

/** The Worker's name for one workspace: Cloudflare allows lowercase letters, digits and dashes, 63 at most. */
export function receiverScriptName(groupId: string): string {
  return `catervas-mail-${groupId.toLowerCase().replace(/[^a-z0-9]/g, "")}`.slice(0, 63);
}
