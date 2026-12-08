import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import Database from "better-sqlite3";
import WebSocket, { WebSocketServer } from "ws";
import { ANSWERED_BY } from "../src/sign-in-relay.js";
import { RECEIVER_SOURCE } from "../src/mail-receiver.js";
import type { CloudflareSend } from "../src/cloudflare-api.js";

/*
 * Stand-ins for email with a workspace's own domains: the receiving program as Catervas uploads it, run in Node with
 * a stand-in Durable Object; a stand-in of a person's Cloudflare account; and a stand-in sign-in relay that offers
 * Catervas's Cloudflare app.
 */

/** The receiving program's own module: its Worker and its Durable Object class, from the exact source Catervas uploads. */
export async function loadReceiver(): Promise<{ worker: any; Mailbox: any }> {
  const module = await import(`data:text/javascript;base64,${Buffer.from(RECEIVER_SOURCE).toString("base64")}`);
  return { worker: module.default, Mailbox: module.Mailbox };
}

/** A Durable Object's SQLite storage, as Cloudflare gives it: exec(sql, ...bindings) answers a cursor. */
function sqlStorage() {
  const db = new Database(":memory:");
  return {
    exec(sql: string, ...bindings: unknown[]) {
      const statement = db.prepare(sql);
      const values = bindings.map((each) => (each instanceof ArrayBuffer ? Buffer.from(each) : each));
      const rows = statement.reader ? (statement.all(...values) as Array<Record<string, unknown>>) : (statement.run(...values), []);
      // Cloudflare gives BLOBs as ArrayBuffers.
      const shaped = rows.map((row) =>
        Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Buffer.isBuffer(value) ? value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) : value])),
      );
      return { toArray: () => shaped, [Symbol.iterator]: () => shaped[Symbol.iterator]() };
    },
  };
}

/** One sent notice, as a socket the stand-in Durable Object holds. */
export interface HeldSocket {
  send(message: string): void;
}

/** The receiving program of one workspace, served over HTTP and WebSocket on this computer, with its mailbox. */
export class FakeReceiver {
  readonly sockets = new Set<HeldSocket>();
  private server: Server | null = null;
  private wss: WebSocketServer | null = null;
  origin = "";
  worker: any;
  mailbox: any;
  env: any;
  /** Requests the receiving program answered, as "METHOD /path". */
  readonly seen: string[] = [];

  constructor(readonly key: string) {}

  async start(): Promise<void> {
    const { worker, Mailbox } = await loadReceiver();
    this.worker = worker;
    const state = { storage: { sql: sqlStorage() }, acceptWebSocket: () => undefined, getWebSockets: () => [...this.sockets] };
    this.mailbox = new Mailbox(state, {});
    const stub = { fetch: (input: string | Request, init?: RequestInit) => this.mailbox.fetch(input instanceof Request ? input : new Request(input, init)) };
    this.env = { CATERVAS_KEY: this.key, MAILBOX: { idFromName: () => "mailbox", get: () => stub } };
    this.server = createServer(async (incoming, outgoing) => {
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(chunk as Buffer);
      const request = new Request(`http://receiver${incoming.url}`, {
        method: incoming.method,
        headers: incoming.headers as Record<string, string>,
        ...(chunks.length > 0 && { body: Buffer.concat(chunks) }),
      });
      this.seen.push(`${incoming.method} ${incoming.url}`);
      const answer: Response = await this.worker.fetch(request, this.env);
      outgoing.writeHead(answer.status, Object.fromEntries(answer.headers.entries()));
      outgoing.end(Buffer.from(await answer.arrayBuffer()));
    });
    this.wss = new WebSocketServer({ noServer: true });
    this.server.on("upgrade", (request, socket, head) => {
      // The Worker lets a socket through only with the workspace's secret, as for every request.
      if (request.headers.authorization !== `Bearer ${this.key}` || request.url !== "/socket") {
        socket.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
        return;
      }
      this.wss!.handleUpgrade(request, socket, head, (ws) => {
        const held: HeldSocket = { send: (message) => ws.send(message) };
        this.sockets.add(held);
        ws.on("message", (data) => this.mailbox.webSocketMessage(held, data.toString()));
        ws.on("close", () => this.sockets.delete(held));
      });
    });
    await new Promise<void>((resolve) => this.server!.listen(0, "127.0.0.1", resolve));
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  /** An email arrives at Cloudflare for an alias, which hands it to the program's email handler. */
  async deliver(to: string, from: string, raw: string | Uint8Array): Promise<{ rejected: string | null }> {
    const bytes = typeof raw === "string" ? new TextEncoder().encode(raw) : raw;
    let rejected: string | null = null;
    await this.worker.email(
      {
        to,
        from,
        rawSize: bytes.byteLength,
        raw: new Response(bytes).body,
        setReject: (reason: string) => {
          rejected = reason;
        },
      },
      this.env,
    );
    return { rejected };
  }

  /** Close every socket, as when Cloudflare restarts the program. */
  dropSockets(): void {
    for (const client of this.wss?.clients ?? []) client.terminate();
  }

  async stop(): Promise<void> {
    for (const client of this.wss?.clients ?? []) client.terminate();
    await new Promise<void>((resolve) => this.server?.close(() => resolve()) ?? resolve());
  }
}

/** A person's Cloudflare account, as far as the email service reaches it. */
export class FakeCloudflare {
  zones = [
    { id: "zone-acme", name: "acme.com", account: { id: "acct-1", name: "Acme" } },
    { id: "zone-dev", name: "acme.dev", account: { id: "acct-1", name: "Acme" } },
  ];
  /** Mail records by name. */
  mx = new Map<string, string[]>([["acme.com", ["aspmx.l.google.com"]]]);
  routingOn = new Set<string>();
  rules = new Map<string, { zone: string; address: string; script: string }>();
  scripts = new Map<string, { metadata: any; source: string; shown: boolean }>();
  workersSubdomain: string | null = "acme-team";
  /**
   * The Workers permission of the sign-in. "admin" ("Workers Admin", which Catervas asks for since 8 December 2026)
   * creates and deletes Workers. "edit" ("Workers Editor", asked for before) changes a Worker that exists, but may
   * neither create nor delete one.
   */
  workersRole: "admin" | "edit" = "admin";
  readonly calls: string[] = [];
  private nextRule = 1;

  /** The CloudflareSend Catervas uses, for one workspace. */
  readonly send: CloudflareSend = async (method, path, body, raw) => {
    this.calls.push(`${method} ${path.split("?")[0]}`);
    const url = new URL(`https://api.cloudflare.com/client/v4${path}`);
    const parts = url.pathname.replace("/client/v4", "").split("/").filter(Boolean);
    const refuse = (status: number, message: string) => {
      throw Object.assign(new Error(`Cloudflare refused: ${message}`), { status, cloudflareStatus: status });
    };
    if (method === "GET" && parts[0] === "zones" && parts.length === 1) return this.zones;
    if (parts[0] === "zones" && parts[2] === "dns_records" && method === "GET") {
      const name = url.searchParams.get("name.exact")!;
      return (this.mx.get(name) ?? []).map((content) => ({ name, content }));
    }
    if (parts[0] === "zones" && parts[2] === "email" && parts[3] === "routing" && parts[4] === "dns" && method === "POST") {
      const name = (body as { name: string }).name;
      this.routingOn.add(name);
      this.mx.set(name, ["route1.mx.cloudflare.net", "route2.mx.cloudflare.net"]);
      return [];
    }
    if (parts[0] === "zones" && parts[4] === "rules" && parts.length === 5 && method === "GET") {
      return [...this.rules.entries()]
        .filter(([, rule]) => rule.zone === parts[1])
        .map(([id, rule]) => ({ id, matchers: [{ type: "literal", field: "to", value: rule.address }], actions: [{ type: rule.script ? "worker" : "forward" }] }));
    }
    if (parts[0] === "zones" && parts[4] === "rules" && method === "POST") {
      const rule = body as { matchers: Array<{ value: string }>; actions: Array<{ value: string[] }> };
      const id = `rule-${this.nextRule++}`;
      this.rules.set(id, { zone: parts[1]!, address: rule.matchers[0]!.value, script: rule.actions[0]!.value[0]! });
      return { id };
    }
    if (parts[0] === "zones" && parts[4] === "rules" && method === "DELETE") {
      if (!this.rules.delete(parts[5]!)) refuse(404, "No such rule.");
      return null;
    }
    if (parts[0] === "accounts" && parts[2] === "workers" && parts[3] === "subdomain" && method === "GET") {
      if (!this.workersSubdomain) refuse(404, "No subdomain.");
      return { subdomain: this.workersSubdomain };
    }
    if (parts[0] === "accounts" && parts[3] === "scripts") {
      const name = parts[4]!;
      if (parts[5] === "settings" && method === "GET") return this.scripts.has(name) ? {} : refuse(404, "No such script.");
      if (parts[5] === "subdomain" && method === "POST") {
        this.scripts.get(name)!.shown = true;
        return {};
      }
      if (parts.length === 5 && method === "PUT") {
        // Cloudflare's answer to "Workers Editor" creating a Worker, in production on 8 December 2026.
        if (!this.scripts.has(name) && this.workersRole !== "admin") refuse(403, "No access to the specified resource.");
        const form = raw!;
        const metadata = JSON.parse(await (form.get("metadata") as Blob).text());
        const source = await (form.get("receiver.js") as Blob).text();
        this.scripts.set(name, { metadata, source, shown: this.scripts.get(name)?.shown ?? false });
        return {};
      }
      if (parts.length === 5 && method === "DELETE") {
        // "Workers Editor" may not delete a Worker.
        if (this.workersRole !== "admin") refuse(403, "Authentication error");
        this.scripts.delete(name);
        return null;
      }
    }
    return refuse(404, `The stand-in does not know ${method} ${url.pathname}.`);
  };
}

/** Catervas's sign-in relay, offering only Catervas's Cloudflare app, and handing back a fixed sign-in. */
export class FakeCloudflareRelay {
  private server: Server | null = null;
  origin = "";
  /** The permissions each sign-in asked for. */
  readonly asked: string[] = [];

  async start(): Promise<void> {
    this.server = createServer(async (incoming, outgoing) => {
      const url = new URL(incoming.url!, "http://relay");
      if (url.pathname === "/apps") {
        outgoing.writeHead(200, { "content-type": "application/json" });
        outgoing.end(JSON.stringify({ microsoft: false, google: false, slack: false, cloudflare: true, github: null }));
        return;
      }
      if (url.pathname === "/start") {
        this.asked.push(url.searchParams.get("scope") ?? "");
        const back = new URL(url.searchParams.get("return")!);
        back.searchParams.set("state", url.searchParams.get("state")!);
        back.searchParams.set("code", "handover-1");
        back.searchParams.set("relay", "1");
        outgoing.writeHead(302, { location: back.href });
        outgoing.end();
        return;
      }
      if (url.pathname === "/collect") {
        outgoing.writeHead(200, { "content-type": "application/json", [ANSWERED_BY]: "provider" });
        outgoing.end(JSON.stringify({ access_token: "cf-token", refresh_token: "cf-renew", expires_in: 3600, token_type: "bearer" }));
        return;
      }
      outgoing.writeHead(404);
      outgoing.end();
    });
    await new Promise<void>((resolve) => this.server!.listen(0, "127.0.0.1", resolve));
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => this.server?.close(() => resolve()) ?? resolve());
  }
}

/** Open a WebSocket to a receiver's stand-in in place of its workers.dev address. */
export function socketTo(receiver: FakeReceiver) {
  return (url: string, key: string) => new WebSocket(url.replace(/^wss:\/\/[^/]+/, receiver.origin.replace(/^http/, "ws")), { headers: { authorization: `Bearer ${key}` } });
}

/** Reach a receiver's stand-in in place of its workers.dev address. */
export function fetchTo(receiver: FakeReceiver) {
  return (input: string, init?: RequestInit) => fetch(input.replace(/^https:\/\/[^/]+/, receiver.origin), init);
}

/** A plain email, as a mail program sends it. */
export function plainEmail(options: { from?: string; to?: string; subject?: string; text?: string; id?: string } = {}): string {
  return [
    `From: ${options.from ?? "Dana Reyes <dana@example.com>"}`,
    `To: ${options.to ?? "support@agents.acme.com"}`,
    `Subject: ${options.subject ?? "Invoice 4417 is late"}`,
    "Date: Sat, 05 Dec 2026 09:12:00 +0000",
    `Message-ID: <${options.id ?? "m1"}@example.com>`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    options.text ?? "Hello, the invoice has not arrived yet.",
    "",
  ].join("\r\n");
}
