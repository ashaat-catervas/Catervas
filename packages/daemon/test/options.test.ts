import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AgentView } from "../src/index.js";
import { Client, boot, tempHome } from "./helpers.js";

let home: string;
let client: Client;

const modelOf = async (agentId: string) =>
  client.ask(agentId, (await client.newSession(agentId)).id, "model");
const choose = (agentId: string, settings: Record<string, string>) =>
  client.call<AgentView>("PATCH", `/api/agents/${agentId}`, { settings });

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("a harness's own options", () => {
  it("are learned from the harness when a conversation opens", async () => {
    const agent = await client.createAgent();
    expect(agent.options).toEqual([]);
    await client.newSession(agent.id);
    expect((await client.agent(agent.id)).options).toEqual([
      {
        id: "model",
        name: "Model",
        description: "Which model answers.",
        category: "model",
        value: "small",
        choices: [
          { value: "small", name: "Small", description: "Quick and cheap." },
          { value: "large", name: "Large", description: "Slower and more capable." },
        ],
      },
      expect.objectContaining({ id: "effort", name: "Effort", category: "thought_level" }),
      expect.objectContaining({ id: "mode", name: "Mode" }),
    ]);
  });

  it("can be chosen per agent, and apply to that agent's next conversation", async () => {
    const first = await client.createAgent();
    const second = await client.createAgent();
    expect(await modelOf(first.id)).toBe("small");

    const chosen = await choose(first.id, { model: "large" });
    expect(chosen.options[0]!.value).toBe("large");
    expect(await modelOf(first.id)).toBe("large");
    // The other agent on the same harness keeps its own choice.
    expect(await modelOf(second.id)).toBe("small");
  });

  it("are still applied after the agent is restarted", async () => {
    const agent = await client.createAgent();
    await client.newSession(agent.id);
    await choose(agent.id, { model: "large" });
    await client.call("POST", `/api/agents/${agent.id}/restart`);
    expect(await modelOf(agent.id)).toBe("large");
    expect((await client.agent(agent.id)).options[0]!.value).toBe("large");
  });

  it("ignore a choice the harness does not offer", async () => {
    const agent = await client.createAgent();
    await choose(agent.id, { model: "enormous", unknown: "x" });
    expect(await modelOf(agent.id)).toBe("small");
  });

  it("carry over to a duplicate", async () => {
    const agent = await client.createAgent();
    await choose(agent.id, { model: "large" });
    const copy = await client.call<AgentView>("POST", `/api/agents/${agent.id}/duplicate`);
    expect(await modelOf(copy.id)).toBe("large");
  });
});

describe("choosing the model and effort from the chat", () => {
  const setOption = (agentId: string, option: string, value: string) =>
    client.call<AgentView>("PUT", `/api/agents/${agentId}/options/${option}`, { value });

  it("changes a conversation that is already open, from its next message", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    expect(await client.ask(agent.id, session.id, "model")).toBe("small");

    const changed = await setOption(agent.id, "model", "large");
    expect(changed.options.find((option) => option.id === "model")!.value).toBe("large");
    expect(await client.ask(agent.id, session.id, "model")).toBe("large");
  });

  it("is kept as the agent's choice for new conversations and after a restart", async () => {
    const agent = await client.createAgent();
    await client.newSession(agent.id);
    await setOption(agent.id, "model", "large");
    expect(await modelOf(agent.id)).toBe("large");
    await client.call("POST", `/api/agents/${agent.id}/restart`);
    expect(await modelOf(agent.id)).toBe("large");
  });

  it("offers the effort levels that follow the chosen model", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    const levels = async () =>
      (await client.agent(agent.id)).options.find((option) => option.id === "effort")!.choices.map((c) => c.value);
    expect(await levels()).toEqual(["low", "medium"]);
    await setOption(agent.id, "model", "large");
    expect(await levels()).toEqual(["low", "medium", "high"]);
    await setOption(agent.id, "effort", "high");
    expect(await client.ask(agent.id, session.id, "effort")).toBe("high");
  });

  it("refuses a choice the harness does not offer", async () => {
    const agent = await client.createAgent();
    await client.newSession(agent.id);
    await expect(setOption(agent.id, "model", "enormous")).rejects.toThrow();
    await expect(setOption(agent.id, "colour", "blue")).rejects.toThrow();
  });
});
