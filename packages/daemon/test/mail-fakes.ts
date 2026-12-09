import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import WebSocket, { WebSocketServer } from "ws";
import { ANSWERED_BY } from "../src/sign-in-relay.js";
import type { CloudflareSend } from "../src/cloudflare-api.js";

/*
 * Stand-ins for email with a workspace's own domains: the Catervas mail Worker, with the same calls as the real one in
 * catervas-ops (mail-worker/); a stand-in of a person's Cloudflare account, whose alias rules forward to the Worker; and
 * a stand-in sign-in relay that offers Catervas's Cloudflare app.
 */

interface Waiting {
  id: string;
  at: number;
  to: string;
  from: string;
  raw: Uint8Array;
}

interface Box {
  tag: string;
  key: string;
  push: string | null;
  address: string;
  mail: Waiting[];
  sockets: Set<WebSocket>;
}

/** The Catervas mail Worker on this computer: one mailbox for each workspace, over HTTP and WebSocket. */
export class FakeMailWorker {
  readonly boxes = new Map<string, Box>();
  /** Requests the Worker answered, as "METHOD /path". */
  readonly seen: string[] = [];
  private server: Server | null = null;
  private wss: WebSocketServer | null = null;
  origin = "";

  async start(): Promise<void> {
    this.server = createServer(async (incoming, outgoing) => {
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(chunk as Buffer);
      this.seen.push(`${incoming.method} ${incoming.url}`);
      const send = (status: number, body: string | Uint8Array = "", headers: Record<string, string> = {}) => {
        outgoing.writeHead(status, headers);
        outgoing.end(body);
      };
      if (incoming.url === "/mailboxes" && incoming.method === "POST") {
        const asked = JSON.parse(Buffer.concat(chunks).toString() || "{}") as { push?: string };
        const tag = randomBytes(20).toString("hex").replace(/[^a-z2-7]/g, "a").padEnd(32, "a").slice(0, 32);
        const box: Box = { tag, key: randomBytes(32).toString("hex"), push: asked.push ?? null, address: `in+${tag}@in.catervas.com`, mail: [], sockets: new Set() };
        this.boxes.set(tag, box);
        return send(201, JSON.stringify({ tag, address: box.address, key: box.key }), { "content-type": "application/json" });
      }
      const box = this.boxOf(incoming.url ?? "", incoming.headers.authorization);
      if (!box) return send(401, "Not allowed.");
      const path = (incoming.url ?? "").slice(`/m/${box.tag}`.length);
      if (path === "/" && incoming.method === "DELETE") {
        for (const socket of box.sockets) socket.close();
        this.boxes.delete(box.tag);
        return send(204);
      }
      if (path === "/mail") return send(200, JSON.stringify(box.mail.map(({ id, at, to, from, raw }) => ({ id, at, to, from, size: raw.byteLength }))), { "content-type": "application/json" });
      const id = path.match(/^\/mail\/([\w-]+)$/)?.[1];
      const found = box.mail.find((each) => each.id === id);
      if (!found) return send(404, "No such email.");
      if (incoming.method === "DELETE") {
        box.mail = box.mail.filter((each) => each !== found);
        return send(204);
      }
      return send(200, found.raw, { "content-type": "message/rfc822", "x-to": found.to, "x-from": found.from, "x-at": String(found.at) });
    });
    this.wss = new WebSocketServer({ noServer: true });
    this.server.on("upgrade", (request, socket, head) => {
      const box = this.boxOf(request.url ?? "", request.headers.authorization);
      if (!box || request.url !== `/m/${box.tag}/socket`) {
        socket.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
        return;
      }
      this.wss!.handleUpgrade(request, socket, head, (ws) => {
        box.sockets.add(ws);
        ws.on("message", (data) => {
          if (data.toString() === "ping") ws.send("pong");
        });
        ws.on("close", () => box.sockets.delete(ws));
      });
    });
    await new Promise<void>((resolve) => this.server!.listen(0, "127.0.0.1", resolve));
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  private boxOf(url: string, authorization: string | undefined): Box | null {
    const tag = url.match(/^\/m\/([a-z2-7]{32})(\/|$)/)?.[1];
    const box = tag ? this.boxes.get(tag) : undefined;
    return box && authorization === `Bearer ${box.key}` ? box : null;
  }

  /** The mailbox of a Catervas address. */
  box(address: string): Box | undefined {
    return [...this.boxes.values()].find((each) => each.address === address.toLowerCase());
  }

  /** Email arrives for a Catervas address, as Cloudflare forwarded it from an alias, or as Cloudflare's own ("cloudflare"). */
  arrive(address: string, to: string, from: string, raw: string | Uint8Array): { rejected: string | null } {
    const box = this.box(address);
    if (!box) return { rejected: "No such Catervas address." };
    const mail: Waiting = { id: randomBytes(16).toString("hex"), at: Date.now(), to: to.toLowerCase(), from, raw: typeof raw === "string" ? new TextEncoder().encode(raw) : raw };
    box.mail.push(mail);
    const notice = JSON.stringify({ type: "new", id: mail.id, at: mail.at, to: mail.to });
    for (const socket of box.sockets) socket.send(notice);
    if (box.push) void fetch(box.push, { method: "POST", headers: { "content-type": "application/json" }, body: notice }).catch(() => null);
    return { rejected: null };
  }

  /** Close every socket, as when Cloudflare restarts the Worker. */
  dropSockets(): void {
    for (const client of this.wss?.clients ?? []) client.terminate();
  }

  async stop(): Promise<void> {
    for (const client of this.wss?.clients ?? []) client.terminate();
    await new Promise<void>((resolve) => this.server?.close(() => resolve()) ?? resolve());
  }
}

/** Cloudflare's confirmation email for a new forward address, with its link. */
export function confirmationEmail(address: string, token: string): string {
  return [
    "From: Cloudflare <noreply@notify.cloudflare.com>",
    `To: ${address}`,
    "Subject: [Action required] Verify your Email Routing address",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    "Verify this Email Routing address to start receiving forwarded emails",
    "",
    "Verify email address: https://dash.cloudflare.com/email_fwdr/verify?token=3D=",
    `${token}`,
    "",
  ].join("\r\n");
}

/** A person's Cloudflare account, as far as the email service reaches it. Its forward rules lead to the mail Worker. */
export class FakeCloudflare {
  zones = [
    { id: "zone-acme", name: "acme.com", account: { id: "acct-1", name: "Acme" } },
    { id: "zone-dev", name: "acme.dev", account: { id: "acct-1", name: "Acme" } },
  ];
  /** Mail records by name. */
  mx = new Map<string, string[]>([["acme.com", ["aspmx.l.google.com"]]]);
  routingOn = new Set<string>();
  /** Rules by id: the address each matches, and where it forwards ("" for a rule that does something else). */
  rules = new Map<string, { zone: string; address: string; forwardTo: string }>();
  /** Forward addresses by id, each with the time the person confirmed it. */
  destinations = new Map<string, { account: string; email: string; verified: string | null; token: string; made: number }>();
  /** Cloudflare refuses to delete a forward address made within this many milliseconds. */
  keepNewForMs = 0;
  readonly calls: string[] = [];
  private nextRule = 1;
  private nextDestination = 1;

  constructor(readonly mailWorker: FakeMailWorker | null = null) {}

  /** The person opens the confirmation link of a forward address. */
  confirm(address: string): void {
    for (const each of this.destinations.values()) if (each.email === address.toLowerCase()) each.verified = "2026-12-09T00:00:00Z";
  }

  /** An email arrives at Cloudflare for an alias: its rule forwards it to the mail Worker. */
  deliver(to: string, from: string, raw: string | Uint8Array): { rejected: string | null } {
    const rule = [...this.rules.values()].find((each) => each.address === to.toLowerCase());
    if (!rule || !rule.forwardTo) return { rejected: "No rule for this address." };
    return this.mailWorker!.arrive(rule.forwardTo, to, from, raw);
  }

  /** The CloudflareSend Catervas uses, for one workspace. */
  readonly send: CloudflareSend = async (method, path, body) => {
    this.calls.push(`${method} ${path.split("?")[0]}`);
    const url = new URL(`https://api.cloudflare.com/client/v4${path}`);
    const parts = url.pathname.replace("/client/v4", "").split("/").filter(Boolean);
    const refuse = (status: number, message: string) => {
      throw Object.assign(new Error(`Cloudflare refused: ${message}`), { status, cloudflareStatus: status });
    };
    const shaped = (id: string) => {
      const each = this.destinations.get(id)!;
      return { id, email: each.email, verified: each.verified };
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
        .map(([id, rule]) => ({ id, matchers: [{ type: "literal", field: "to", value: rule.address }], actions: [{ type: "forward", value: [rule.forwardTo] }] }));
    }
    if (parts[0] === "zones" && parts[4] === "rules" && method === "POST") {
      const rule = body as { matchers: Array<{ value: string }>; actions: Array<{ type: string; value: string[] }> };
      const forwardTo = rule.actions[0]!.value[0]!;
      // Cloudflare refuses a forward rule to an address nobody confirmed (code 2054).
      if (rule.actions[0]!.type !== "forward" || ![...this.destinations.values()].some((each) => each.email === forwardTo && each.verified)) {
        refuse(400, "Destination address not verified.");
      }
      const id = `rule-${this.nextRule++}`;
      this.rules.set(id, { zone: parts[1]!, address: rule.matchers[0]!.value, forwardTo });
      return { id };
    }
    if (parts[0] === "zones" && parts[4] === "rules" && method === "DELETE") {
      if (!this.rules.delete(parts[5]!)) refuse(404, "No such rule.");
      return null;
    }
    if (parts[0] === "accounts" && parts[2] === "email" && parts[3] === "routing" && parts[4] === "addresses") {
      if (parts.length === 5 && method === "GET") return [...this.destinations.keys()].filter((id) => this.destinations.get(id)!.account === parts[1]).map(shaped);
      if (parts.length === 5 && method === "POST") {
        const email = (body as { email: string }).email.toLowerCase();
        const id = `dest-${this.nextDestination++}`;
        const token = `TOKEN${randomBytes(24).toString("hex")}`;
        this.destinations.set(id, { account: parts[1]!, email, verified: null, token, made: Date.now() });
        // Cloudflare sends its confirmation email to the new address at once.
        this.mailWorker?.arrive(email, "cloudflare", "bounce@cf-bounce.notify.cloudflare.com", confirmationEmail(email, token));
        return shaped(id);
      }
      const id = parts[5]!;
      if (!this.destinations.has(id)) refuse(404, "No such address.");
      if (method === "DELETE") {
        if (Date.now() - this.destinations.get(id)!.made < this.keepNewForMs) refuse(429, "Destination address has been created too recently");
        this.destinations.delete(id);
        return null;
      }
      return shaped(id);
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
