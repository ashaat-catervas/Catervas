import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catervasOpening, GroupSpec, type StoredEvent } from "@catervas/core";
import { startDaemon, type AgentView, type GoalView, type GroupView, type SessionView } from "../src/index.js";
import { isGoalToolName } from "../src/manager.js";
import { Client, sleep, tempHome } from "./helpers.js";

/**
 * A workspace may hold several agents that the person talks to, beside any
 * number of agents that only run jobs (owner, 7 December 2026; from
 * 26 November 2026 it held only one). They form no team. What Catervas tells
 * the workspace's agent, the cards it is given and the goal the person sets, comes to it
 * as notices. The stand-in harness uses the workspace tools as "catervas ..."
 * at the start of a message tells it to, and answers a notice as a line
 * "fake: ..." in it says; see its own notes.
 */

const home = tempHome();
let client: Client;
let counter = 0;

beforeAll(async () => {
  const daemon = await startDaemon({ home, port: 0, notices: { limits: { tickMs: 300 } } });
  client = new Client(daemon);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

const newGroup = () => client.call<GroupView>("POST", "/api/groups", { name: `One agent ${++counter}` });
const goal = (groupId: string) => client.call<GoalView>("GET", `/api/groups/${groupId}/goal`);

async function refused(work: Promise<unknown>): Promise<{ status: number; message: string }> {
  try {
    await work;
  } catch (error) {
    return { status: (error as { status: number }).status, message: (error as Error).message };
  }
  throw new Error("It was not refused.");
}

/** Everything an agent was sent, as the messages of the "user" side of its conversations, whole and in order. */
function received(events: StoredEvent[]): { sessionId: string | null; text: string }[] {
  const out: { sessionId: string | null; text: string }[] = [];
  let open = false;
  for (const { event, sessionId } of events) {
    if (event.type === "message.delta" && event.role === "user") {
      if (open && out[out.length - 1]!.sessionId === sessionId) out[out.length - 1]!.text += event.text;
      else out.push({ sessionId, text: event.text });
      open = true;
    } else {
      open = false;
    }
  }
  return out;
}

/** Wait until Catervas has sent an agent something that holds these words, and give it back. */
async function waitForNotice(agentId: string, words: string, timeoutMs = 10_000): Promise<{ sessionId: string | null; text: string }> {
  const matches = (text: string) => catervasOpening(text) !== null && text.includes(words);
  const events = await client.waitForEvents(agentId, (all) => received(all).some((each) => matches(each.text)), timeoutMs);
  return received(events).find((each) => matches(each.text))!;
}

async function waitForGoal(groupId: string, done: (view: GoalView) => boolean, timeoutMs = 10_000): Promise<GoalView> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const view = await goal(groupId);
    if (done(view)) return view;
    if (Date.now() > deadline) throw new Error(`Timed out. Goal: ${JSON.stringify(view)}`);
    await sleep(25);
  }
}

describe("several agents in each workspace", () => {
  it("makes a second agent the person talks to beside the first, and agents that only run jobs", async () => {
    const group = await newGroup();
    const first = await client.createAgent({ name: `First${counter}`, groupId: group.id, start: false });
    const second = await client.createAgent({ name: `Second${counter}`, groupId: group.id, start: false });
    expect(second.jobsOnly).toBe(false);
    const jobs = await client.createAgent({ name: `Jobs${counter}`, groupId: group.id, start: false, jobsOnly: true });
    expect(jobs.jobsOnly).toBe(true);
    const names = (await client.call<AgentView[]>("GET", "/api/agents")).filter((agent) => agent.group?.id === group.id).map((agent) => agent.name);
    expect(names.sort()).toEqual([first.name, second.name, jobs.name].sort());
    // The goal goes to the oldest agent that the person talks to.
    expect((await goal(group.id)).agent).toMatchObject({ id: first.id });
  });

  it("keeps an agent to talk to when the first is deleted, and lets an agent that only runs jobs talk at any time", async () => {
    // The fault of 7 December 2026: Goose was added beside Claude Code, Claude Code was deleted, and no agent was left to talk to.
    const group = await newGroup();
    const first = await client.createAgent({ name: `Claude${counter}`, groupId: group.id, start: false });
    const added = await client.createAgent({ name: `Goose${counter}`, groupId: group.id, start: false });
    const jobs = await client.createAgent({ name: `Runner${counter}`, groupId: group.id, start: false, jobsOnly: true });
    const switched = await client.call<AgentView>("PATCH", `/api/agents/${jobs.id}`, { jobsOnly: false });
    expect(switched.jobsOnly).toBe(false);
    await client.call("DELETE", `/api/agents/${first.id}`);
    const left = (await client.call<AgentView[]>("GET", "/api/agents")).filter((agent) => agent.group?.id === group.id);
    expect(left.map((agent) => agent.id).sort()).toEqual([added.id, jobs.id].sort());
    expect(left.every((agent) => !agent.jobsOnly)).toBe(true);
    // The goal now goes to the oldest agent left.
    expect((await goal(group.id)).agent).toMatchObject({ id: added.id });
  });

  it("gives the workspace's agent no team connection, and the goal's tools in the workspace connection", async () => {
    const group = await newGroup();
    const agent = await client.createAgent({ name: `Tools${counter}`, groupId: group.id });
    const session = await client.newSession(agent.id);
    const servers = JSON.parse(await client.ask(agent.id, session.id, "connectors")) as { name: string }[];
    expect(servers.map((server) => server.name)).not.toContain("catervas-team");
    expect(servers.map((server) => server.name)).toContain("catervas-workspace");
    const reply = await client.ask(agent.id, session.id, "catervas read-goal");
    expect(reply).toContain("The person has set no goal");
  });

  it("reads a workspace saved with a team, keeping its goal", () => {
    const parsed = GroupSpec.parse({ id: "grp_old", ownerId: "local", name: "Old", team: { managerId: "ag_x", goal: "Ship it", goalSetAt: 5 } });
    expect(parsed.goal).toEqual({ text: "Ship it", setAt: 5 });
    expect("team" in parsed).toBe(false);
  });
});

describe("the goal", () => {
  it("is handed to the workspace's agent in a conversation of its own, and reported on", async () => {
    const group = await newGroup();
    const agent = await client.createAgent({ name: `Goal${counter}`, groupId: group.id, approvals: "auto-all" });
    await client.call("PATCH", `/api/groups/${group.id}`, { goal: "Write the plan.\nfake: goal done The plan is on the page Plan." });
    expect(await goal(group.id)).toMatchObject({ text: expect.stringContaining("Write the plan."), state: "not-started", agent: { id: agent.id } });
    await client.call("POST", `/api/groups/${group.id}/goal/start`);
    const notice = await waitForNotice(agent.id, "Write the plan.");
    expect(notice.text.startsWith("From Catervas:")).toBe(true);
    expect(notice.text).toContain("report_goal");
    const done = await waitForGoal(group.id, (view) => view.state === "done");
    expect(done.summary).toBe("The plan is on the page Plan.");
    const sessions = await client.call<SessionView[]>("GET", `/api/agents/${agent.id}/sessions`);
    const opened = sessions.find((each) => each.id === notice.sessionId)!;
    expect(opened.title).toBe("Goal · Write the plan.");
    expect(opened.fromCatervas).toBe(true);
  });

  it("cannot be handed over in a workspace with no agent, or with no goal", async () => {
    const group = await newGroup();
    expect((await refused(client.call("POST", `/api/groups/${group.id}/goal/start`))).status).toBe(409);
    await client.call("PATCH", `/api/groups/${group.id}`, { goal: "Something" });
    const none = await refused(client.call("POST", `/api/groups/${group.id}/goal/start`));
    expect(none.message).toContain("Make the workspace's agent first");
  });

  it("is reported without asking the person, even by an agent set to ask", async () => {
    expect(isGoalToolName("mcp__catervas-workspace__report_goal")).toBe(true);
    expect(isGoalToolName("mcp__other__report_goal")).toBe(false);
    const group = await newGroup();
    const agent = await client.createAgent({ name: `Asks${counter}`, groupId: group.id, approvals: "ask" });
    await client.call("PATCH", `/api/groups/${group.id}`, { goal: "Tidy up." });
    const session = await client.newSession(agent.id);
    const reply = await client.ask(agent.id, session.id, "catervas ask-first goal working Half way.");
    expect(reply).toContain("Recorded.");
    expect((await goal(group.id)).summary).toBe("Half way.");
  });
});

describe("cards for the workspace's agent", () => {
  it("tells the agent about a card in a conversation of its own, and what the person writes on it there", async () => {
    const group = await newGroup();
    const agent = await client.createAgent({ name: `Cards${counter}`, groupId: group.id, approvals: "auto-all" });
    const card = await client.call<{ id: string }>("POST", `/api/groups/${group.id}/kanban/cards`, { title: "Fix the footer", assignee: agent.id });
    const given = await waitForNotice(agent.id, "Fix the footer");
    expect(given.text).toContain("The person gave you a card");
    await client.call("POST", `/api/groups/${group.id}/kanban/cards/${card.id}/comments`, { body: "Use the new logo." });
    const comment = await waitForNotice(agent.id, "Use the new logo.");
    expect(comment.sessionId).toBe(given.sessionId);
  });

  it("starts a stopped agent to tell it about a card", async () => {
    const group = await newGroup();
    const agent = await client.createAgent({ name: `Asleep${counter}`, groupId: group.id, start: false, approvals: "auto-all" });
    await client.call("POST", `/api/groups/${group.id}/kanban/cards`, { title: "Wake up for this", assignee: agent.id });
    await waitForNotice(agent.id, "Wake up for this");
    expect((await client.agent(agent.id)).state).toBe("running");
  });

  it("hands a comment on the card being worked on over in the next tool answer, and keeps a new card for a conversation of its own", async () => {
    const group = await newGroup();
    const agent = await client.createAgent({ name: `Busy${counter}`, groupId: group.id, approvals: "auto-all" });
    // The card's own work: when told about it, the agent works a while and then reads the board.
    const card = await client.call<{ id: string }>("POST", `/api/groups/${group.id}/kanban/cards`, {
      title: "Long work",
      description: "fake: after 1500 board",
      assignee: agent.id,
    });
    const given = await waitForNotice(agent.id, "Long work");
    // While it works, the person writes on that card and gives it another one.
    await client.call("POST", `/api/groups/${group.id}/kanban/cards/${card.id}/comments`, { body: "Use the blue one." });
    await client.call("POST", `/api/groups/${group.id}/kanban/cards`, { title: "Separate work", assignee: agent.id });
    const events = await client.waitForEvents(agent.id, (all) =>
      all.some((each) => each.sessionId === given.sessionId && each.event.type === "message.delta" && each.event.role === "assistant" && each.event.text.includes("arrived for you while you were working")),
    );
    const replyHere = events
      .filter((each) => each.sessionId === given.sessionId && each.event.type === "message.delta" && each.event.role === "assistant")
      .map((each) => (each.event as { text: string }).text)
      .join("");
    expect(replyHere).toContain("Use the blue one.");
    // The board it read lists the new card, but the notice about it was not handed over here.
    expect(replyHere).not.toContain('gave you a card on the workspace\'s board: "Separate work"');
    const separate = await waitForNotice(agent.id, "Separate work");
    expect(separate.sessionId).not.toBe(given.sessionId);
  });

  it("does not let the agent give a card to another agent", async () => {
    const group = await newGroup();
    const agent = await client.createAgent({ name: `Giver${counter}`, groupId: group.id, approvals: "auto-all" });
    const jobs = await client.createAgent({ name: `Taker${counter}`, groupId: group.id, start: false, jobsOnly: true });
    const card = await client.call<{ id: string }>("POST", `/api/groups/${group.id}/kanban/cards`, { title: "Someone's card" });
    const session = await client.newSession(agent.id);
    const reply = await client.ask(agent.id, session.id, `catervas give ${card.id} | ${jobs.name}`);
    expect(reply).toContain("Only the person gives cards to other agents");
    // It may still take the card itself.
    const taken = await client.ask(agent.id, session.id, `catervas give ${card.id} | me`);
    expect(taken).not.toContain("Only the person gives cards to other agents");
  });
});
