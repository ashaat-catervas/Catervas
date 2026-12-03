import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentPaths, type AgentExport } from "@catervas/core";
import type { AgentView, HarnessFileView } from "../src/index.js";
import { DEFAULT_INSTRUCTIONS_PATH } from "../src/manager.js";
import { Client, boot, tempHome } from "./helpers.js";

/** What every new agent's instructions begin with. */
const voice = fs.readFileSync(DEFAULT_INSTRUCTIONS_PATH, "utf8");

let home: string;
let client: Client;

const files = (agentId: string) =>
  client.call<HarnessFileView[]>("GET", `/api/agents/${agentId}/files`);
const save = (agentId: string, name: string, content: string) =>
  client.call<HarnessFileView[]>("PUT", `/api/agents/${agentId}/files/${name}`, { content });
const fakeFolder = (agentId: string) => path.join(agentPaths(agentId, home).home, ".fake");

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("an agent's own instructions and settings", () => {
  it("are offered for editing without anyone naming a file, the instructions holding Catervas's way of writing", async () => {
    const agent = await client.createAgent({ start: false });
    expect(await files(agent.id)).toEqual([
      expect.objectContaining({ id: "instructions", label: "Instructions", content: voice, problem: null }),
      expect.objectContaining({ id: "settings", format: "json", content: "", problem: null }),
    ]);
  });

  it("tell a running agent how to write, until a person removes it", async () => {
    const agent = await client.createAgent();
    const read = async () =>
      client.ask(agent.id, (await client.newSession(agent.id)).id, "read .fake/INSTRUCTIONS.md");
    expect(await read()).toBe(voice);

    // Once a person has emptied the file, starting the agent again does not bring it back.
    await save(agent.id, "instructions", "");
    await client.call("POST", `/api/agents/${agent.id}/restart`);
    expect(await read()).toBe("(missing)");
    expect((await files(agent.id))[0]!.content).toBe("");
  });

  it("stay empty in a duplicate or a saved file of an agent whose instructions were removed", async () => {
    const agent = await client.createAgent({ start: false });
    await save(agent.id, "instructions", "");
    const copy = await client.call<AgentView>("POST", `/api/agents/${agent.id}/duplicate`);
    expect((await files(copy.id))[0]!.content).toBe("");
    const exported = await client.call<AgentExport>("GET", `/api/agents/${agent.id}/export`);
    const loaded = await client.call<AgentView>("POST", "/api/agents/import", exported);
    expect((await files(loaded.id))[0]!.content).toBe("");
  });

  it("reach the agent's harness once saved, and no other agent", async () => {
    const first = await client.createAgent();
    const second = await client.createAgent();
    const saved = await save(first.id, "instructions", "Always answer in French.");
    expect(saved[0]!.content).toBe("Always answer in French.");

    const read = async (agentId: string) =>
      client.ask(agentId, (await client.newSession(agentId)).id, "read .fake/INSTRUCTIONS.md");
    expect(await read(first.id)).toBe("Always answer in French.");
    expect(await read(second.id)).toBe(voice);
    expect((await files(second.id))[0]!.content).toBe(voice);
  });

  it("show what the harness itself has written", async () => {
    const agent = await client.createAgent({ start: false });
    fs.mkdirSync(fakeFolder(agent.id), { recursive: true });
    fs.writeFileSync(path.join(fakeFolder(agent.id), "settings.json"), '{"theme":"dark"}');
    expect((await files(agent.id))[1]!.content).toBe('{"theme":"dark"}');
  });

  it("refuse settings that the harness could not read, and keep what was there", async () => {
    const agent = await client.createAgent({ start: false });
    await save(agent.id, "settings", '{"theme":"dark"}');
    await expect(save(agent.id, "settings", '{"theme": ')).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("not valid JSON"),
    });
    expect((await files(agent.id))[1]!.content).toBe('{"theme":"dark"}');
  });

  it("refuse a settings file that is not one set of settings", async () => {
    const agent = await client.createAgent({ start: false });
    for (const text of ["[1,2]", "null", '"dark"']) {
      await expect(save(agent.id, "settings", text)).rejects.toMatchObject({
        status: 400,
        message: expect.stringContaining("one set of settings"),
      });
    }
  });

  it("remove the file when the text is cleared", async () => {
    const agent = await client.createAgent({ start: false });
    await save(agent.id, "instructions", "Be brief.");
    await save(agent.id, "instructions", "");
    expect(fs.existsSync(path.join(fakeFolder(agent.id), "INSTRUCTIONS.md"))).toBe(false);
  });

  it("say so when asked for a file the harness does not have", async () => {
    const agent = await client.createAgent({ start: false });
    await expect(save(agent.id, "passwords", "x")).rejects.toMatchObject({ status: 404 });
  });

  it("never follow a link an agent has put in the file's place", async () => {
    const agent = await client.createAgent({ start: false });
    const outside = path.join(home, "outside.txt");
    fs.writeFileSync(outside, "not the agent's");
    fs.mkdirSync(fakeFolder(agent.id), { recursive: true });
    fs.rmSync(path.join(fakeFolder(agent.id), "INSTRUCTIONS.md"), { force: true });
    fs.symlinkSync(outside, path.join(fakeFolder(agent.id), "INSTRUCTIONS.md"));

    const [instructions] = await files(agent.id);
    expect(instructions).toMatchObject({ content: null });
    expect(instructions!.problem).toContain("not an ordinary file");
    await expect(save(agent.id, "instructions", "overwrite")).rejects.toMatchObject({ status: 400 });
    expect(fs.readFileSync(outside, "utf8")).toBe("not the agent's");
  });

  it("never follow a folder that leads outside the agent's own folder", async () => {
    const agent = await client.createAgent({ start: false });
    const elsewhere = path.join(home, "elsewhere");
    fs.mkdirSync(elsewhere);
    fs.mkdirSync(agentPaths(agent.id, home).home, { recursive: true });
    fs.rmSync(fakeFolder(agent.id), { recursive: true, force: true });
    fs.symlinkSync(elsewhere, fakeFolder(agent.id));

    await expect(save(agent.id, "instructions", "escape")).rejects.toMatchObject({ status: 400 });
    expect(fs.readdirSync(elsewhere)).toEqual([]);
  });

  it("go with a duplicate", async () => {
    const agent = await client.createAgent({ start: false });
    await save(agent.id, "instructions", "Always answer in Dutch.");
    await save(agent.id, "settings", '{"theme":"dark"}');
    const copy = await client.call<AgentView>("POST", `/api/agents/${agent.id}/duplicate`);
    expect(
      await client.ask(copy.id, (await client.newSession(copy.id)).id, "read .fake/INSTRUCTIONS.md"),
    ).toBe("Always answer in Dutch.");
    expect((await files(copy.id))[1]!.content).toBe('{"theme":"dark"}');
  });

  it("are written into a saved file and come back when it is loaded", async () => {
    const agent = await client.createAgent({ start: false });
    await save(agent.id, "instructions", "Always answer in Spanish.");
    const exported = await client.call<AgentExport>("GET", `/api/agents/${agent.id}/export`);
    expect(exported.harnessFiles).toEqual([
      { id: "instructions", content: "Always answer in Spanish." },
    ]);
    const copy = await client.call<AgentView>("POST", "/api/agents/import", exported);
    expect((await files(copy.id))[0]!.content).toBe("Always answer in Spanish.");
  });

  it("are skipped one by one when a saved file holds something unusable", async () => {
    const agent = await client.createAgent({ start: false });
    const exported = await client.call<AgentExport>("GET", `/api/agents/${agent.id}/export`);
    const copy = await client.call<AgentView>("POST", "/api/agents/import", {
      ...exported,
      harnessFiles: [
        { id: "settings", content: "{not json" },
        { id: "passwords", content: "x" },
        { id: "instructions", content: "Be brief." },
      ],
    });
    const [instructions, settings] = await files(copy.id);
    expect(instructions!.content).toBe("Be brief.");
    expect(settings!.content).toBe("");
  });

  it("are not needed in a file saved by an older version", async () => {
    const agent = await client.createAgent({ start: false });
    const exported = await client.call<Record<string, unknown>>(
      "GET",
      `/api/agents/${agent.id}/export`,
    );
    delete exported.harnessFiles;
    const copy = await client.call<AgentView>("POST", "/api/agents/import", exported);
    expect((await files(copy.id))[0]!.content).toBe("");
  });
});

describe("instruction files a person adds, such as RULES.md", () => {
  const added = (name: string) => encodeURIComponent(`extra:${name}`);
  const rules = (agentId: string) => path.join(fakeFolder(agentId), "rules");

  it("are saved in the harness's folder of extra instructions and listed after its own files", async () => {
    const agent = await client.createAgent({ start: false });
    const after = await save(agent.id, added("RULES.md"), "Never push to main.");
    expect(fs.readFileSync(path.join(rules(agent.id), "RULES.md"), "utf8")).toBe("Never push to main.");
    expect(after.map((file) => file.id)).toEqual(["instructions", "settings", "extra:RULES.md"]);
    expect(after[2]).toMatchObject({ label: "RULES.md", format: "text", extra: true, content: "Never push to main." });
  });

  it("reach the running agent", async () => {
    const agent = await client.createAgent();
    await save(agent.id, added("style.md"), "Write short sentences.");
    expect(await client.ask(agent.id, (await client.newSession(agent.id)).id, "read .fake/rules/style.md")).toBe(
      "Write short sentences.",
    );
  });

  it("are removed when their text is cleared", async () => {
    const agent = await client.createAgent({ start: false });
    await save(agent.id, added("RULES.md"), "Be careful.");
    const after = await save(agent.id, added("RULES.md"), "");
    expect(fs.existsSync(path.join(rules(agent.id), "RULES.md"))).toBe(false);
    expect(after.some((file) => file.extra)).toBe(false);
  });

  it("refuse a name that is not a plain Markdown file name", async () => {
    const agent = await client.createAgent({ start: false });
    for (const name of ["../escape.md", "notes.txt", ".hidden.md", "a/b.md", "settings.json", `${"x".repeat(70)}.md`]) {
      await expect(save(agent.id, added(name), "x")).rejects.toMatchObject({ status: 400 });
    }
    expect(fs.existsSync(path.join(fakeFolder(agent.id), "escape.md"))).toBe(false);
  });

  it("never follow a rules folder that leads outside the agent's own folder", async () => {
    const agent = await client.createAgent({ start: false });
    const elsewhere = path.join(home, "rules-elsewhere");
    fs.mkdirSync(elsewhere);
    fs.writeFileSync(path.join(elsewhere, "secret.md"), "not the agent's");
    fs.mkdirSync(fakeFolder(agent.id), { recursive: true });
    fs.rmSync(rules(agent.id), { recursive: true, force: true });
    fs.symlinkSync(elsewhere, rules(agent.id));

    expect((await files(agent.id)).some((file) => file.extra)).toBe(false);
    await expect(save(agent.id, added("RULES.md"), "escape")).rejects.toMatchObject({ status: 400 });
    expect(fs.readdirSync(elsewhere)).toEqual(["secret.md"]);
  });

  it("go with a duplicate and a saved file", async () => {
    const agent = await client.createAgent({ start: false });
    await save(agent.id, added("RULES.md"), "Ask before deleting.");
    const copy = await client.call<AgentView>("POST", `/api/agents/${agent.id}/duplicate`);
    expect((await files(copy.id)).find((file) => file.id === "extra:RULES.md")?.content).toBe("Ask before deleting.");
    const exported = await client.call<AgentExport>("GET", `/api/agents/${agent.id}/export`);
    expect(exported.harnessFiles).toContainEqual({ id: "extra:RULES.md", content: "Ask before deleting." });
    const loaded = await client.call<AgentView>("POST", "/api/agents/import", exported);
    expect((await files(loaded.id)).find((file) => file.id === "extra:RULES.md")?.content).toBe("Ask before deleting.");
  });
});

describe("the folder where an agent's files are kept", () => {
  it("is part of what the dashboard is told about the agent", async () => {
    const agent = await client.createAgent({ start: false });
    expect(agent.workspacePath).toBe(agentPaths(agent.id, home).workspace);
  });
});
