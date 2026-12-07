import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { receiverScriptName, receiverUpload } from "../src/mail-receiver.js";
import { FakeReceiver, plainEmail } from "./mail-fakes.js";

/*
 * The receiving program Catervas places in a person's Cloudflare account, run from the exact source Catervas uploads,
 * with a stand-in Durable Object. It keeps each email until Catervas deletes it, tells connected sockets at once,
 * and answers nobody without the workspace's secret.
 */

let receiver: FakeReceiver;
const key = "secret-of-the-workspace";
const call = (path: string, init: RequestInit = {}, secret = key) =>
  fetch(`${receiver.origin}${path}`, { ...init, headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${secret}` } });

beforeAll(async () => {
  receiver = new FakeReceiver(key);
  await receiver.start();
});
afterAll(() => receiver.stop());

describe("the receiving program", () => {
  it("answers nobody without the workspace's secret", async () => {
    expect((await call("/mail", {}, "wrong")).status).toBe(401);
    expect((await fetch(`${receiver.origin}/mail`)).status).toBe(401);
  });

  it("keeps an email, tells the sockets at once, gives it back whole and deletes it when asked", async () => {
    const told: string[] = [];
    const socket = { send: (message: string) => told.push(message) };
    receiver.sockets.add(socket);
    expect((await receiver.deliver("Support@agents.acme.com", "dana@example.com", plainEmail())).rejected).toBeNull();
    receiver.sockets.delete(socket);
    expect(told).toHaveLength(1);
    const notice = JSON.parse(told[0]!);
    expect(notice).toMatchObject({ type: "new", to: "support@agents.acme.com" });

    const waiting = (await (await call("/mail")).json()) as Array<{ id: string; to: string; from: string }>;
    expect(waiting).toEqual([expect.objectContaining({ id: notice.id, to: "support@agents.acme.com", from: "dana@example.com" })]);
    const one = await call(`/mail/${notice.id}`);
    expect(one.headers.get("x-to")).toBe("support@agents.acme.com");
    expect(await one.text()).toBe(plainEmail());
    expect((await call(`/mail/${notice.id}`, { method: "DELETE" })).status).toBe(204);
    expect(await (await call("/mail")).json()).toEqual([]);
  });

  it("keeps a large email in pieces and gives back every byte", async () => {
    const big = new Uint8Array(3 * 1024 * 1024 + 123).map((_, i) => i % 251);
    await receiver.deliver("support@agents.acme.com", "x@example.com", big);
    const [entry] = (await (await call("/mail")).json()) as Array<{ id: string; size: number }>;
    expect(entry!.size).toBe(big.byteLength);
    const back = new Uint8Array(await (await call(`/mail/${entry!.id}`)).arrayBuffer());
    expect(back).toEqual(big);
    await call(`/mail/${entry!.id}`, { method: "DELETE" });
  });

  it("refuses an email larger than 25 MB before reading it", async () => {
    const { rejected } = await receiver.deliver("support@agents.acme.com", "x@example.com", new Uint8Array(25 * 1024 * 1024 + 1));
    expect(rejected).toMatch(/25 MB/);
    expect(await (await call("/mail")).json()).toEqual([]);
  });

  // Catervas Cloud keeps no connection open, so the program sends it a notice of each email (owner, 6 December 2026).
  it("sends a notice of each new email to the push address, with the secret, and keeps the email until it is fetched", async () => {
    const pushes: Array<{ authorization: string | undefined; body: string }> = [];
    const cloud = createServer((incoming, outgoing) => {
      let body = "";
      incoming.on("data", (chunk) => (body += chunk));
      incoming.on("end", () => {
        pushes.push({ authorization: incoming.headers.authorization, body });
        outgoing.writeHead(204).end();
      });
    });
    await new Promise<void>((resolve) => cloud.listen(0, "127.0.0.1", resolve));
    const waited: Promise<unknown>[] = [];
    receiver.env.CATERVAS_PUSH_URL = `http://127.0.0.1:${(cloud.address() as AddressInfo).port}/api/mail-in/grp_1/acct-1`;
    try {
      const raw = new TextEncoder().encode(plainEmail());
      await receiver.worker.email(
        { to: "support@agents.acme.com", from: "dana@example.com", rawSize: raw.byteLength, raw: new Response(raw).body, setReject: () => undefined },
        receiver.env,
        { waitUntil: (work: Promise<unknown>) => waited.push(work) },
      );
      await Promise.all(waited);
    } finally {
      delete receiver.env.CATERVAS_PUSH_URL;
      await new Promise<void>((resolve) => cloud.close(() => resolve()));
    }
    expect(pushes).toHaveLength(1);
    expect(pushes[0]!.authorization).toBe(`Bearer ${key}`);
    const notice = JSON.parse(pushes[0]!.body);
    expect(notice).toMatchObject({ type: "new", to: "support@agents.acme.com" });
    // Only the notice travels: the email itself waits in the mailbox until Catervas fetches and deletes it.
    expect(pushes[0]!.body).not.toContain("invoice");
    expect(((await (await call("/mail")).json()) as Array<{ id: string }>).map((each) => each.id)).toEqual([notice.id]);
    await call(`/mail/${notice.id}`, { method: "DELETE" });
  });

  it("keeps the email when the push address cannot be reached", async () => {
    receiver.env.CATERVAS_PUSH_URL = "http://127.0.0.1:1/nowhere";
    try {
      expect((await receiver.deliver("support@agents.acme.com", "dana@example.com", plainEmail())).rejected).toBeNull();
    } finally {
      delete receiver.env.CATERVAS_PUSH_URL;
    }
    const waiting = (await (await call("/mail")).json()) as Array<{ id: string }>;
    expect(waiting).toHaveLength(1);
    await call(`/mail/${waiting[0]!.id}`, { method: "DELETE" });
  });

  it("answers a ping, so that Catervas notices a connection that died", () => {
    const told: string[] = [];
    receiver.mailbox.webSocketMessage({ send: (message: string) => told.push(message) }, "ping");
    expect(told).toEqual(["pong"]);
  });
});

describe("what Catervas uploads", () => {
  it("binds the mailbox and the secret, and creates the SQLite class only on the first upload", () => {
    const first = receiverUpload("k", true).metadata as any;
    expect(first.main_module).toBe("receiver.js");
    expect(first.bindings).toEqual([
      { type: "durable_object_namespace", name: "MAILBOX", class_name: "Mailbox" },
      { type: "secret_text", name: "CATERVAS_KEY", text: "k" },
    ]);
    expect(first.migrations).toEqual({ new_tag: "v1", new_sqlite_classes: ["Mailbox"] });
    expect((receiverUpload("k", false).metadata as any).migrations).toBeUndefined();
  });

  it("gives the program the push address where Catervas keeps no connection open", () => {
    const bindings = (receiverUpload("k", true, "https://app.example/api/mail-in/grp_1/acct-1").metadata as any).bindings;
    expect(bindings).toContainEqual({ type: "plain_text", name: "CATERVAS_PUSH_URL", text: "https://app.example/api/mail-in/grp_1/acct-1" });
  });

  it("names each workspace's program as Cloudflare allows", () => {
    const name = receiverScriptName("grp_AB12_cd34");
    expect(name).toBe("catervas-mail-grpab12cd34");
    expect(name).toMatch(/^[a-z0-9-]{1,63}$/);
  });
});
