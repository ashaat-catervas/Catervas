import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { STAND_IN_HEADER } from "../../daemon/src/sockets.js";
import { cloudHarnesses } from "../src/worker.js";
import { StandInBox } from "./stand-in-box.js";

// Goose, the default agent program, in the cloud (owner, 5 December 2026: "the cloud version can only have Goose
// for now"). The tests' deployment offers Claude Code as well, so that the older tests keep their agents.

const worker = (exports as unknown as { default: Fetcher }).default;
const boxOf = (agentId: string) => StandInBox.all.get(env.AGENTS.idFromName(agentId).toString())!;

async function call(method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
  const response = await worker.fetch(`https://catervas.test${path}`, {
    method,
    headers: { [STAND_IN_HEADER]: "ada", ...(body !== undefined && { "content-type": "application/json" }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text === "" ? undefined : JSON.parse(text) };
}

describe("Goose in the cloud", () => {
  it("is the only program a deployment offers unless it says otherwise", () => {
    expect(cloudHarnesses({}).map((harness) => harness.id)).toEqual(["goose"]);
    expect(cloudHarnesses({ CLOUD_PROGRAMS: "goose,claude-code" }).map((harness) => harness.id)).toEqual(["goose", "claude-code"]);
    expect(cloudHarnesses({ CLOUD_PROGRAMS: "claude-code" }).map((harness) => harness.id)).toEqual(["claude-code"]);
  });

  it("refuses a program the deployment does not offer", async () => {
    const group = (await call("POST", "/api/groups", { name: "No Codex" })).body.id as string;
    const made = await call("POST", "/api/agents", { name: "Cody", harness: { id: "codex" }, groupId: group });
    expect(made.status).toBe(400);
    expect(made.body.error).toBe("Agents in the cloud run Goose or Claude Code for now.");
  });

  it("gives a new workspace a Goose agent when no program is asked for", async () => {
    const made = await call("POST", "/api/groups", { name: "Goose first", firstAgent: true });
    expect(made.status).toBeLessThan(300);
    const agents = (await call("GET", "/api/agents")).body as { name: string; harness: { id: string } }[];
    expect(agents.find((agent) => agent.name === "Goose first-agent")?.harness.id).toBe("goose");
  });

  it("starts Goose with its own folder, the workspace's key through the proxy, the full model name and its note in a file", async () => {
    const group = (await call("POST", "/api/groups", { name: "Goose start" })).body.id as string;
    const made = await call("POST", "/api/agents", { name: "Gus", harness: { id: "goose" }, groupId: group });
    expect(made.status).toBe(201);
    expect((await call("POST", `/api/agents/${made.body.id}/start`)).status).toBeLessThan(300);
    const box = boxOf(made.body.id);
    const launch = box.launches.at(-1)!.launch;
    expect(launch.command).toBe("/usr/local/bin/goose-acp");
    expect(launch.env.GOOSE_PATH_ROOT).toBe("/home/agent/.goose");
    expect(launch.env.GOOSE_DISABLE_KEYRING).toBe("1");
    expect(JSON.parse(launch.env.CONTEXT_FILE_NAMES!)).toContain("CATERVAS.md");
    // Goose takes no note when a conversation opens, so the note is in its own file and not sent as a system prompt.
    expect(launch.systemPrompt).toBeUndefined();
    expect(box.disk.home.get(".goose/config/CATERVAS.md")).toContain("Catervas");
    const started = box.starts.at(-1)!.env;
    expect(started.GOOSE_PROVIDER).toBe("anthropic");
    expect(started.GOOSE_MODEL).toBe("claude-haiku-5-5");
    expect(started.ANTHROPIC_MODEL).toBeUndefined();
  });

  it("keeps a person's instructions in Goose's AGENTS.md, apart from Catervas's note", async () => {
    const group = (await call("POST", "/api/groups", { name: "Goose words" })).body.id as string;
    const made = await call("POST", "/api/agents", { name: "Gwen", harness: { id: "goose" }, groupId: group });
    expect((await call("PUT", `/api/agents/${made.body.id}/files/instructions`, { content: "Answer in French." })).status).toBeLessThan(300);
    expect((await call("POST", `/api/agents/${made.body.id}/start`)).status).toBeLessThan(300);
    const box = boxOf(made.body.id);
    expect(box.disk.home.get(".goose/config/AGENTS.md")).toBe("Answer in French.");
    expect(box.disk.home.get(".claude/CLAUDE.md")).toBeUndefined();
    const files = (await call("GET", `/api/agents/${made.body.id}/files`)).body as { id: string; content: string }[];
    expect(files.find((file) => file.id === "instructions")?.content).toBe("Answer in French.");
  });
});
