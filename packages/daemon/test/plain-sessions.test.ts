import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AgentView, GroupView } from "../src/index.js";
import { getAdapter } from "@catervas/adapters";
import { Client, boot, tempHome } from "./helpers.js";

/*
 * A plain conversation: Catervas asks a workspace's agent a question with nothing of the workspace around it, as
 * Visibility asks buyer questions, so that the answer is the one anyone would get. The harness gets no connectors,
 * no briefing and an empty folder outside the agent's project, the first message carries no workspace note, the
 * harness is set to ask whatever the agent's own mode, and Catervas answers every tool request itself: web searches
 * yes, anything else no.
 */

let home: string;
let client: Client;
let group: GroupView;

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
  group = await client.call<GroupView>("POST", "/api/groups", { name: "Zorblat Pastries" });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

async function plain(agent: AgentView): Promise<string> {
  const session = await client.call<{ id: string }>("POST", `/api/agents/${agent.id}/sessions`, { plain: true });
  return session.id;
}

describe("a plain conversation", () => {
  it("carries no connectors, no briefing, no workspace note and no project folder", async () => {
    const agent = await client.createAgent({ name: "zed", groupId: group.id });
    const ordinary = await client.call<{ id: string }>("POST", `/api/agents/${agent.id}/sessions`, {});
    // The control: an ordinary conversation of the same agent has all of them.
    expect(await client.ask(agent.id, ordinary.id, "connectors")).toContain("catervas-workspace");
    expect(await client.ask(agent.id, ordinary.id, "system-prompt")).toContain("Zorblat Pastries");
    const id = await plain(agent);
    expect(await client.ask(agent.id, id, "connectors")).toBe("[]");
    expect(await client.ask(agent.id, id, "system-prompt")).toBe("(none)");
    // Only the web tools, and no setting sources of the agent's profile, as Claude Code is opened.
    expect(JSON.parse(await client.ask(agent.id, id, "session-meta"))).toEqual({ claudeCode: { options: { tools: ["WebSearch", "WebFetch"], settingSources: [] } } });
    expect(await client.ask(agent.id, ordinary.id, "session-meta")).toBe("null");
    const folder = await client.ask(agent.id, id, "session-cwd");
    expect(folder).toMatch(/catervas-plain-/);
    expect(folder).not.toContain(home);
    const events = await client.events(agent.id);
    const sent = events.filter((stored) => stored.sessionId === id && stored.event.type === "message.delta" && stored.event.role === "user");
    expect(sent.map((stored) => (stored.event as { text: string }).text).join("")).not.toContain("<catervas-workspace>");
  });

  it("allows web searches and refuses every other tool itself, with nothing on Waiting on you, even for an agent set never to ask", async () => {
    const other = await client.call<GroupView>("POST", "/api/groups", { name: "Free workspace" });
    const agent = await client.createAgent({ name: "free", groupId: other.id, approvals: "auto-all" });
    const ordinary = await client.call<{ id: string }>("POST", `/api/agents/${agent.id}/sessions`, {});
    expect(await client.ask(agent.id, ordinary.id, "mode")).toBe("auto");
    const id = await plain(agent);
    expect(await client.ask(agent.id, id, "mode")).toBe("ask");
    expect(await client.ask(agent.id, id, "search best pastries")).toBe("searched: best pastries");
    expect(await client.ask(agent.id, id, "tool")).toBe("tool rejected");
    const events = await client.events(agent.id);
    expect(events.some((stored) => stored.event.type === "permission.request" || stored.event.type === "permission.resolved")).toBe(false);
    // The mode shown for the agent stays its own.
    const view = await client.call<AgentView>("GET", `/api/agents/${agent.id}`);
    expect(view.options.find((option) => option.id === "mode")?.value).toBe("auto");
    // The agent's own conversations keep its own mode.
    const later = await client.call<{ id: string }>("POST", `/api/agents/${agent.id}/sessions`, {});
    expect(await client.ask(agent.id, later.id, "mode")).toBe("auto");
  });

  it("is refused for a harness that cannot be limited to web tools", async () => {
    const other = await client.call<GroupView>("POST", "/api/groups", { name: "No limits" });
    const agent = await client.createAgent({ name: "nolimit", groupId: other.id });
    const fake = getAdapter("fake")! as { plainMeta?: Record<string, unknown> };
    const kept = fake.plainMeta;
    delete fake.plainMeta;
    try {
      await expect(client.call("POST", `/api/agents/${agent.id}/sessions`, { plain: true })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("cannot be limited to web tools") });
      // Visibility does not offer such an agent for Claude either.
      expect(client.daemon.manager.claudeRoute(other.id)).toMatchObject({ reason: expect.stringContaining("not Claude Code") });
    } finally {
      fake.plainMeta = kept;
    }
  });
});
