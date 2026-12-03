import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AgentView, SessionView } from "../src/index.js";
import { Client, boot, reply, sleep, tempHome } from "./helpers.js";

let home: string;
let client: Client;
let agent: AgentView;

const sessions = () => client.call<SessionView[]>("GET", `/api/agents/${agent.id}/sessions`);
const one = async (id: string) => (await sessions()).find((session) => session.id === id)!;

async function eventually<T>(read: () => Promise<T>, wanted: (value: T) => boolean): Promise<T> {
  for (let tries = 0; tries < 150; tries++) {
    const value = await read();
    if (wanted(value)) return value;
    await sleep(20);
  }
  throw new Error(`Never looked as expected: ${JSON.stringify(await read())}`);
}

beforeEach(async () => {
  home = tempHome();
  client = await boot(home);
  agent = await client.createAgent();
});

afterEach(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("an agent that waits on a result after its reply ended", () => {
  it("shows as working while a command it left running goes on, in that conversation only, and not afterwards", async () => {
    const quiet = await client.newSession(agent.id);
    await client.ask(agent.id, quiet.id, "/hello");
    const session = await client.newSession(agent.id);
    expect(await client.ask(agent.id, session.id, "background 700")).toMatch(/^started /);

    // The reply has ended, yet the conversation waits on the command.
    expect(await one(session.id)).toMatchObject({ status: "working", waitingForResult: true });
    expect(await one(quiet.id)).toMatchObject({ status: "done", waitingForResult: false });
    expect(await client.agent(agent.id)).toMatchObject({ activity: "busy", waitingForResult: true });

    // When the command ends, the harness carries the conversation on by itself, and then the mark goes.
    const done = await eventually(() => one(session.id), (each) => each.status === "done");
    expect(done.waitingForResult).toBe(false);
    expect(await client.agent(agent.id)).toMatchObject({ activity: "idle", waitingForResult: false });
    expect(reply(await client.events(agent.id))).toMatch(/finished bg/);
  });

  it("is shown as free once a command that ended in the middle of a long reply is over, however much was written after", async () => {
    const session = await client.newSession(agent.id);
    expect(await client.ask(agent.id, session.id, "background-in-long-reply 200")).toMatch(/finished bg/);
    await eventually(() => one(session.id), (each) => each.status === "done" && !each.waitingForResult);
    expect(await client.agent(agent.id)).toMatchObject({ activity: "idle", waitingForResult: false });
  });

  it("shows as working until a wake-up it set for itself has come", async () => {
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, "wakeup 600");
    expect(await one(session.id)).toMatchObject({ status: "working", waitingForResult: true });
    await eventually(() => one(session.id), (each) => each.status === "done" && !each.waitingForResult);
    expect((await client.agent(agent.id)).activity).toBe("idle");
  });

  it("is shown as free once a compaction the harness started by itself has finished, and the step as finished", async () => {
    const session = await client.newSession(agent.id);
    expect(await client.ask(agent.id, session.id, "idle-compact 100")).toBe("left alone");
    const compact = await eventually(
      () => client.events(agent.id),
      (events) => events.some((each) => each.event.type === "tool.call" && each.event.name === "Compact conversation"),
    );
    const id = compact.find((each) => each.event.type === "tool.call" && each.event.name === "Compact conversation")!.event as { id: string };
    await eventually(() => client.events(agent.id), (events) => events.some((each) => each.event.type === "tool.update" && each.event.id === id.id && each.event.output !== undefined));
    const updates = (await client.events(agent.id)).flatMap((each) => (each.event.type === "tool.update" && each.event.id === id.id ? [each.event.status] : []));
    expect(updates.at(-1)).toBe("ok");
    await eventually(() => one(session.id), (each) => each.status === "done" && !each.waitingForResult);
    expect(await client.agent(agent.id)).toMatchObject({ activity: "idle", waitingForResult: false });
  });

  it("takes a message written while it waits, and keeps waiting afterwards", async () => {
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, "background 60000");
    expect(await client.ask(agent.id, session.id, "/hello")).toBe("hello from a command");
    expect(await one(session.id)).toMatchObject({ status: "working", waitingForResult: true });
  });

  it("drops the mark when the person presses Stop", async () => {
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, "background 60000");
    expect((await one(session.id)).waitingForResult).toBe(true);
    await client.call("POST", `/api/agents/${agent.id}/sessions/${session.id}/cancel`);
    await eventually(() => one(session.id), (each) => !each.waitingForResult);
    expect((await client.agent(agent.id)).activity).toBe("idle");
  });

  it("keeps the mark across a restart of Catervas while the wait goes on, and drops it once the agent stops", async () => {
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, "background 60000");

    await client.daemon.close();
    client = await boot(home);
    expect(await one(session.id)).toMatchObject({ status: "working", waitingForResult: true });

    await client.call("POST", `/api/agents/${agent.id}/stop`);
    await eventually(() => client.agent(agent.id), (view) => view.state === "stopped");
    expect((await one(session.id)).waitingForResult).toBe(false);

    // Nothing waits any more, so a restart of Catervas and of the agent brings no mark back.
    await client.daemon.close();
    client = await boot(home);
    await client.call("POST", `/api/agents/${agent.id}/start`);
    await eventually(() => client.agent(agent.id), (view) => view.state === "running");
    expect(await client.agent(agent.id)).toMatchObject({ activity: "idle", waitingForResult: false });
    expect((await one(session.id)).waitingForResult).toBe(false);
  });
});
