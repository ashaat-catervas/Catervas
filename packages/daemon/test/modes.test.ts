import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AgentView } from "../src/index.js";
import { Client, boot, reply, tempHome } from "./helpers.js";

let home: string;
let client: Client;

const modeOf = (agent: AgentView) => agent.options.find((option) => option.id === "mode")!;
const setOption = (agentId: string, option: string, value: string) =>
  client.call<AgentView>("PUT", `/api/agents/${agentId}/options/${option}`, { value });

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

/** Ask the agent to carry out a plan, wait for the request to leave plan mode, and answer it. */
async function approvePlan(agentId: string, sessionId: string, optionId: string): Promise<string> {
  const before = (await client.events(agentId)).length;
  await client.prompt(agentId, sessionId, "plan tidy the reports folder");
  const waiting = await client.waitForAgent(agentId, (view) => view.pendingPermissions.length > 0);
  const request = waiting.pendingPermissions[0]!;
  expect(request.toolKind).toBe("switch_mode");
  await client.call("POST", `/api/agents/${agentId}/permissions/${request.id}`, { optionId });
  const events = await client.waitForEvents(agentId, (all) =>
    all.slice(before).some((stored) => stored.event.type === "turn.end"),
  );
  return reply(events.slice(before));
}

describe("a harness's modes", () => {
  it("are offered as the harness reports them, with the modes that never ask marked", async () => {
    const agent = await client.createAgent();
    await client.newSession(agent.id);
    const mode = modeOf(await client.agent(agent.id));
    expect(mode.category).toBe("mode");
    expect(mode.choices.map((choice) => choice.value)).toEqual(["ask", "auto", "plan"]);
    expect(mode.choices.find((choice) => choice.value === "auto")!.neverAsks).toBe(true);
    expect(mode.choices.find((choice) => choice.value === "ask")!.neverAsks).toBeUndefined();
  });

  it("always leaves the request to leave plan mode to a person, even when everything is approved", async () => {
    const agent = await client.createAgent({ approvals: "auto-all", settings: { mode: "plan" } });
    const session = await client.newSession(agent.id);
    // Answered by a person with the answer an automatic approval would not have picked.
    expect(await approvePlan(agent.id, session.id, "exit-plan-auto")).toBe("plan approved, now auto");
  });

  it("is not undone by picking another model", async () => {
    const agent = await client.createAgent({ settings: { mode: "plan" } });
    const session = await client.newSession(agent.id);
    await approvePlan(agent.id, session.id, "exit-plan-auto");
    await setOption(agent.id, "model", "large");
    await client.call("POST", `/api/agents/${agent.id}/restart`);
    expect(await client.ask(agent.id, session.id, "mode")).toBe("auto");
  });

  it("still shows the mode in effect after Catervas itself restarts", async () => {
    const agent = await client.createAgent({ settings: { mode: "plan" } });
    const session = await client.newSession(agent.id);
    await approvePlan(agent.id, session.id, "exit-plan-auto");
    await client.daemon.close();
    client = await boot(home);
    expect(modeOf(await client.agent(agent.id)).value).toBe("auto");
    expect(await client.ask(agent.id, session.id, "mode")).toBe("auto");
  });

  it("shows the mode the harness moved to by itself, and keeps the agent's own choice for new conversations", async () => {
    const agent = await client.createAgent({ settings: { mode: "plan" } });
    const session = await client.newSession(agent.id);
    expect(modeOf(await client.agent(agent.id)).value).toBe("plan");

    expect(await approvePlan(agent.id, session.id, "exit-plan-auto")).toBe("plan approved, now auto");
    const after = await client.agent(agent.id);
    expect(modeOf(after).value).toBe("auto");
    expect(after.settings.mode).toBe("plan");
    // The harness reported the change twice; it is recorded once.
    const changes = (await client.events(agent.id)).filter((stored) => stored.event.type === "options.update");
    expect(changes).toHaveLength(1);

    const fresh = await client.newSession(agent.id);
    expect(await client.ask(agent.id, fresh.id, "mode")).toBe("plan");
    expect(modeOf(await client.agent(agent.id)).value).toBe("plan");
  });

  it("keeps a conversation out of plan mode after a restart, until the mode is chosen again", async () => {
    const agent = await client.createAgent({ settings: { mode: "plan" } });
    const session = await client.newSession(agent.id);
    await approvePlan(agent.id, session.id, "exit-plan-auto");

    await client.call("POST", `/api/agents/${agent.id}/restart`);
    expect(await client.ask(agent.id, session.id, "mode")).toBe("auto");

    // A mode the person picks afterwards wins over the harness's earlier change.
    await setOption(agent.id, "mode", "ask");
    await client.call("POST", `/api/agents/${agent.id}/restart`);
    expect(await client.ask(agent.id, session.id, "mode")).toBe("ask");
  });

  it("can be changed from the chat in a conversation already open", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    expect(await client.ask(agent.id, session.id, "mode")).toBe("ask");
    const changed = await setOption(agent.id, "mode", "plan");
    expect(modeOf(changed).value).toBe("plan");
    expect(await client.ask(agent.id, session.id, "mode")).toBe("plan");
  });
});
