import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeAgentPath } from "@catervas/adapters";
import { agentPaths } from "@catervas/core";
import { startDaemon } from "../src/index.js";
import { Client, boot, tempHome } from "./helpers.js";

const FOUR = ["docx", "pdf", "pptx", "xlsx"];

let home: string;
let client: Client;
const originalPath = process.env.PATH;

beforeAll(async () => {
  home = tempHome();
  // A harness with no place for skills, added with a manifest that names none.
  const bin = path.join(home, "host-bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(
    path.join(bin, "plain-harness"),
    `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "plain-harness 1.0.0"; exit 0; fi\nexec "${process.execPath}" "${fakeAgentPath}"\n`,
    { mode: 0o755 },
  );
  process.env.PATH = `${bin}${path.delimiter}${originalPath}`;
  fs.mkdirSync(path.join(home, "manifests"), { recursive: true });
  fs.writeFileSync(
    path.join(home, "manifests", "plain.json"),
    JSON.stringify({ id: "plain", displayName: "Plain Harness", binaries: ["plain-harness"], launch: { kind: "binary", args: ["acp"] } }),
  );
  client = await boot(home);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  process.env.PATH = originalPath;
  fs.rmSync(home, { recursive: true, force: true });
});

/** The skills the agent's program finds in its own skills folder, as the stand-in harness lists them. */
async function skillsSeenBy(agentId: string): Promise<string[]> {
  const session = await client.newSession(agentId);
  return (await client.ask(agentId, session.id, "skills")).split(",").filter((name) => name !== "" && name !== "(none)");
}

/** Stop this daemon and start another on the same home, as an update of Catervas does. */
async function restart(): Promise<void> {
  await client.daemon.close();
  client = new Client(await startDaemon({ home, port: 0 }));
}

describe("the skills for attached files", () => {
  it("are given to every new agent, from the catalogue, and its program finds them", async () => {
    const agent = await client.createAgent();
    expect([...agent.skills].sort()).toEqual(FOUR);
    for (const name of FOUR) {
      expect(fs.existsSync(path.join(agentPaths(agent.id, home).skills, name, "SKILL.md"))).toBe(true);
    }
    expect((await skillsSeenBy(agent.id)).sort()).toEqual(FOUR);
    // The person's own shelf of skills is left as it was.
    expect(await client.call<unknown[]>("GET", "/api/skills")).toEqual([]);
  });

  it("are not given back after a person removed one, when Catervas starts again", async () => {
    const agent = await client.createAgent();
    await client.call("DELETE", `/api/agents/${agent.id}/skills/pptx`);
    await restart();
    expect([...(await client.agent(agent.id)).skills].sort()).toEqual(["docx", "pdf", "xlsx"]);
  });

  it("are given once to an agent made before Catervas gave them, when Catervas starts after its update", async () => {
    const agent = await client.createAgent();
    // As an agent from before: none of the four, and no mark that they were given.
    for (const name of FOUR) await client.call("DELETE", `/api/agents/${agent.id}/skills/${name}`);
    fs.rmSync(path.join(agentPaths(agent.id, home).skills, ".catervas-file-skills"));
    expect((await client.agent(agent.id)).skills).toEqual([]);
    await restart();
    expect([...(await client.agent(agent.id)).skills].sort()).toEqual(FOUR);
    await client.call("DELETE", `/api/agents/${agent.id}/skills/pdf`);
    await restart();
    expect((await client.agent(agent.id)).skills).not.toContain("pdf");
  });

  it("are not given to an agent whose program has no place for skills", async () => {
    const agent = await client.createAgent({ harness: { id: "plain" } });
    expect(agent.skills).toEqual([]);
    expect(fs.existsSync(agentPaths(agent.id, home).skills)).toBe(false);
  });

  it("are left out of an agent written to a file while unchanged, and written when the person changed one", async () => {
    const agent = await client.createAgent();
    const plain = await client.call<{ skills: { name: string }[] }>("GET", `/api/agents/${agent.id}/export`);
    expect(plain.skills).toEqual([]);
    fs.appendFileSync(path.join(agentPaths(agent.id, home).skills, "pdf", "SKILL.md"), "\nAlways say the page count.\n");
    const changed = await client.call<{ skills: { name: string; files: Record<string, string> }[] }>("GET", `/api/agents/${agent.id}/export`);
    expect(changed.skills.map((skill) => skill.name)).toEqual(["pdf"]);
    expect(changed.skills[0]!.files["SKILL.md"]).toContain("Always say the page count.");
    // Made again from the file, the agent has the changed copy, and the other three from the catalogue.
    const again = await client.call<{ id: string; skills: string[] }>("POST", "/api/agents/import", changed);
    expect([...again.skills].sort()).toEqual(FOUR);
    expect(fs.readFileSync(path.join(agentPaths(again.id, home).skills, "pdf", "SKILL.md"), "utf8")).toContain("Always say the page count.");
  });

  it("go with a copy of an agent exactly as the original has them", async () => {
    const agent = await client.createAgent();
    await client.call("DELETE", `/api/agents/${agent.id}/skills/xlsx`);
    const copy = await client.call<{ id: string; skills: string[] }>("POST", `/api/agents/${agent.id}/duplicate`);
    expect([...copy.skills].sort()).toEqual(["docx", "pdf", "pptx"]);
    expect(fs.existsSync(path.join(agentPaths(copy.id, home).skills, "xlsx"))).toBe(false);
  });
});
