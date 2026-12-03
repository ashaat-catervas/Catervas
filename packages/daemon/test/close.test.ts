import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { daemonPaths } from "@catervas/core";
import { CLOSE_GRACE_MS } from "../src/index.js";
import { FakeService } from "./fakes.js";
import { Client, boot, tempHome } from "./helpers.js";

let home: string;
let client: Client;
let service: FakeService;

beforeEach(async () => {
  service = new FakeService();
  await service.start();
  home = tempHome();
  client = await boot(home);
});

afterEach(async () => {
  await client.daemon.close();
  await service.stop();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("closing the daemon", () => {
  it("ends even while an agent keeps a connector's stream open", async () => {
    // A real Claude Code agent kept a stream from a connector open through the daemon,
    // and closing then waited for it forever: the daemon stopped answering but never ended.
    const notes = await client.call<{ id: string }>("POST", "/api/connectors", {
      kind: "http",
      name: "notes",
      url: `${service.origin}/mcp`,
      signIn: true,
    });
    const created = await client.createAgent({ start: false });
    await client.call("POST", `/api/agents/${created.id}/connectors`, { connectorId: notes.id });
    await client.call("POST", `/api/agents/${created.id}/start`);
    const { url } = await client.call<{ url: string }>("POST", `/api/agents/${created.id}/connectors/notes/sign-in`);
    const approve = await fetch(`${url}&login=ada`, { redirect: "manual" });
    await (await fetch(approve.headers.get("location")!)).text();
    const session = await client.newSession(created.id);
    const [given] = JSON.parse(await client.ask(created.id, session.id, "connectors"));

    const stream = await fetch(given.url, {
      headers: { authorization: given.headers[0].value, accept: "text/event-stream" },
    });
    expect(stream.status).toBe(200);
    const reader = stream.body!.getReader();
    await reader.read();

    await client.destroyAll();
    const started = Date.now();
    await client.daemon.close();
    expect(Date.now() - started).toBeLessThan(CLOSE_GRACE_MS + 2000);
    // Only a daemon that has finished closing says it is no longer running.
    expect(fs.existsSync(daemonPaths(home).info)).toBe(false);
    await reader.read().catch(() => undefined);
  }, 20000);
});
