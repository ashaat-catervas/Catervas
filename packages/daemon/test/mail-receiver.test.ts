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

  it("names each workspace's program as Cloudflare allows", () => {
    const name = receiverScriptName("grp_AB12_cd34");
    expect(name).toBe("catervas-mail-grpab12cd34");
    expect(name).toMatch(/^[a-z0-9-]{1,63}$/);
  });
});
