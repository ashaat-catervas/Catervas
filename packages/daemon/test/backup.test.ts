import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { agentPaths } from "@catervas/core";
import {
  createBackup,
  listBackups,
  restoreBackup,
  type AgentView,
  type Finding,
  type LibraryConnector,
} from "../src/index.js";
import { Client, PNG, boot, tempHome } from "./helpers.js";

let home: string;
let client: Client;

beforeEach(async () => {
  home = tempHome();
  client = await boot(home);
});

afterEach(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("backup and restore", () => {
  it("brings back an agent that was deleted, with its history, its key and its own files", async () => {
    const connector = await client.call<LibraryConnector>("POST", "/api/connectors", {
      kind: "stdio",
      name: "database",
      command: "db-mcp",
      secrets: ["DB_PASSWORD"],
    });
    const agent = await client.createAgent({ name: "keeper", start: false });
    await client.call("POST", `/api/agents/${agent.id}/connectors`, {
      connectorId: connector.id,
      secrets: { DB_PASSWORD: "hunter2" },
    });
    await client.call("POST", `/api/agents/${agent.id}/start`);
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, "write note.txt remembered");
    await client.call("POST", `/api/agents/${agent.id}/stop`);

    const made = await client.call<{ name: string; bytes: number }>("POST", "/api/backups");
    expect(made.bytes).toBeGreaterThan(0);
    expect((await client.call<{ name: string }[]>("GET", "/api/backups")).map((b) => b.name)).toEqual([
      made.name,
    ]);

    // Everything is lost.
    await client.call("DELETE", `/api/agents/${agent.id}`);
    expect(await client.call<AgentView[]>("GET", "/api/agents")).toEqual([]);
    await client.daemon.close();

    restoreBackup(home, made.name);
    client = await boot(home);

    const back = await client.agent(agent.id);
    expect(back.name).toBe("keeper");
    expect(back.connectors[0]).toMatchObject({ name: "database", missing: [] });
    expect((await client.events(agent.id)).length).toBeGreaterThan(0);
    expect(fs.readFileSync(path.join(agentPaths(agent.id, home).home, "note.txt"), "utf8")).toBe(
      "remembered",
    );

    // The key came back with it and still reaches the agent.
    await client.call("POST", `/api/agents/${agent.id}/start`);
    const fresh = await client.newSession(agent.id);
    const seen = JSON.parse(await client.ask(agent.id, fresh.id, "connectors"));
    expect(seen[0].env).toContainEqual({ name: "DB_PASSWORD", value: "hunter2" });
  });

  it("can be made while agents are working", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    await client.prompt(agent.id, session.id, "stream 20 20");
    const made = await createBackup(home);
    expect(listBackups(home).map((backup) => backup.name)).toContain(made.name);
    await client.waitForEvents(agent.id, (events) =>
      events.some((stored) => stored.event.type === "turn.end"),
    );
  });

  it("leaves workspaces out", async () => {
    const agent = await client.createAgent({ start: false });
    fs.writeFileSync(path.join(agentPaths(agent.id, home).workspace, "big.bin"), "x".repeat(1000));
    const made = await createBackup(home);
    expect(
      fs.existsSync(path.join(home, "backups", made.name, "agents", agent.id, "workspace")),
    ).toBe(false);
  });

  it("brings back a workspace's pictures", async () => {
    const group = await client.call<{ id: string }>("POST", "/api/groups", { name: "launch" });
    const send = await fetch(`${client.daemon.url}/api/groups/${group.id}/files?name=dot.png`, {
      method: "POST",
      headers: { authorization: `Bearer ${client.daemon.token}`, "content-type": "image/png" },
      body: PNG,
    });
    const file = (await send.json()) as { id: string };
    const made = await createBackup(home);

    // The workspace is deleted, and its pictures with it.
    await client.call("DELETE", `/api/groups/${group.id}`);
    expect(fs.existsSync(path.join(home, "files", group.id))).toBe(false);
    await client.daemon.close();

    restoreBackup(home, made.name);
    client = await boot(home);
    expect(fs.readFileSync(path.join(home, "files", group.id, file.id))).toEqual(PNG);
    const got = await fetch(`${client.daemon.url}/api/groups/${group.id}/files/${file.id}`, {
      headers: { authorization: `Bearer ${client.daemon.token}` },
    });
    expect(Buffer.from(await got.arrayBuffer())).toEqual(PNG);
  });

  it("refuses to put back a backup that does not exist", () => {
    expect(() => restoreBackup(home, "no-such-backup")).toThrow(/no backup named/);
  });
});

describe("the setup check", () => {
  it("says what is fine and what needs attention, in plain words", async () => {
    const broken = await client.createAgent({ name: "fragile" });
    const session = await client.newSession(broken.id);
    await client.prompt(broken.id, session.id, "crash");
    await client.waitForAgent(broken.id, (agent) => agent.state === "error");

    const findings = await client.call<Finding[]>("GET", "/api/doctor");
    const texts = findings.map((finding) => finding.text);
    expect(texts.some((text) => /^Node\.js .* is new enough\.$/.test(text))).toBe(true);
    expect(texts).toContain("The git program is installed.");
    expect(texts).toContain("GitHub sign-in has no app of your own yet. Catervas shows the steps for one the first time you press Connect GitHub.");
    expect(findings).toContainEqual({
      level: "problem",
      text: expect.stringMatching(/^fragile stopped with a problem: /),
    });
    expect(texts).toContain("1 agent, 0 running.");
  });
});
