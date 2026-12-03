import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentPaths } from "@catervas/core";
import type { AgentView } from "../src/index.js";
import type { JobDetail, JobRunEntry } from "../src/job-book.js";
import { Client, boot, sleep, tempHome } from "./helpers.js";

/**
 * Agents that only run jobs (owner's decision of 23 November 2026): no chat of their own, stopped while no run is
 * going, started for a run and stopped again when it ends. While a run goes, its conversation is the only chat.
 */

let home: string;
let client: Client;

const job = (agent: AgentView, fake: string) =>
  client.call<JobDetail>("POST", `/api/agents/${agent.id}/jobs`, {
    name: `Check ${Math.random().toString(36).slice(2, 7)}`,
    schedule: { days: "every day", time: "12:00" },
    steps: [{ key: "one", kind: "task", title: "One", instructions: `Do it.\nfake: ${fake}` }],
  });

async function until<T>(read: () => Promise<T>, ok: (value: T) => boolean): Promise<T> {
  for (let tries = 0; tries < 800; tries++) {
    const value = await read();
    if (ok(value)) return value;
    await sleep(25);
  }
  throw new Error("Timed out.");
}

const runs = (id: string) => client.call<JobRunEntry[]>("GET", `/api/jobs/${id}/runs`);

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("an agent that only runs jobs", () => {
  it("is made stopped, even when asked to start, and refuses a chat of its own", async () => {
    const agent = await client.createAgent({ name: "watcher", jobsOnly: true });
    expect(agent).toMatchObject({ jobsOnly: true, state: "stopped" });
    await expect(client.call("POST", `/api/agents/${agent.id}/sessions`)).rejects.toThrow(/only runs jobs, so it has no chat of its own/);
  });

  it("is started for a run, keeps the run's conversation open while it goes, and is stopped when it ends", async () => {
    const agent = await client.createAgent({ name: "runner", jobsOnly: true });
    const made = await job(agent, "until go");
    await client.call("POST", `/api/jobs/${made.id}/run`);
    const going = await until(() => runs(made.id), ([run]) => run !== undefined && run.sessionIds.length === 1 && run.state === "running");
    expect((await client.agent(agent.id)).state).toBe("running");
    // The run's conversation is the agent's only chat: a new one is refused while the run goes.
    await expect(client.call("POST", `/api/agents/${agent.id}/sessions`)).rejects.toThrow(/only runs jobs/);
    expect((await client.call<{ id: string }[]>("GET", `/api/agents/${agent.id}/sessions`)).map((each) => each.id)).toEqual(going[0]!.sessionIds);
    const fake = path.join(agentPaths(agent.id, home).home, ".fake");
    fs.mkdirSync(fake, { recursive: true });
    fs.writeFileSync(path.join(fake, "go"), "");
    const [ended] = await until(() => runs(made.id), ([run]) => run !== undefined && run.endedAt !== null);
    expect(ended!.state).toBe("done");
    await until(() => client.agent(agent.id), (view) => view.state === "stopped");
  });

  it("is stopped after a run even when the person had started it first", async () => {
    const agent = await client.createAgent({ name: "early", jobsOnly: true });
    await client.call("POST", `/api/agents/${agent.id}/start`);
    await until(() => client.agent(agent.id), (view) => view.state === "running");
    const made = await job(agent, "done");
    await client.call("POST", `/api/jobs/${made.id}/run`);
    await until(() => runs(made.id), ([run]) => run !== undefined && run.endedAt !== null);
    await until(() => client.agent(agent.id), (view) => view.state === "stopped");
  });

  it("stops at once when an agent is switched to run jobs only, and chats again when switched back", async () => {
    const agent = await client.createAgent({ name: "switched", start: true });
    await until(() => client.agent(agent.id), (view) => view.state === "running");
    const changed = await client.call<AgentView>("PATCH", `/api/agents/${agent.id}`, { jobsOnly: true });
    expect(changed.jobsOnly).toBe(true);
    await until(() => client.agent(agent.id), (view) => view.state === "stopped");
    await client.call("PATCH", `/api/agents/${agent.id}`, { jobsOnly: false });
    await client.call("POST", `/api/agents/${agent.id}/start`);
    await until(() => client.agent(agent.id), (view) => view.state === "running");
    expect((await client.newSession(agent.id)).id).toMatch(/^ses_/);
  });
});
