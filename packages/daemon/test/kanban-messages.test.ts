import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catervasOpening, withoutWorkspaceNote, type StoredEvent } from "@catervas/core";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type KanbanCardDetail } from "../src/index.js";
import { Client, tempHome } from "./helpers.js";

/*
 * Who hears about a card on a workspace's board, and who may give cards to agents.
 * The owner decided on 2026-11-16 that an agent given a card is told in a
 * message, unless the person switches that off for the workspace. Since 26
 * November 2026 a workspace holds one agent that the person talks to, and only
 * the person gives cards to agents.
 */

let client: Client;
let counter = 0;

interface Workspace {
  group: GroupView;
  /** The agent the person talks to. */
  ada: AgentView;
  /** An agent that only runs jobs. */
  jo: AgentView;
}

/** A workspace with its agent, whose name begins with Ada, and an agent that only runs jobs, whose name begins with Jo. */
async function makeWorkspace(kanban?: Record<string, unknown>): Promise<Workspace> {
  const n = ++counter;
  const group = await client.call<GroupView>("POST", "/api/groups", { name: `Board ${n}` });
  const ada = await client.createAgent({ name: `Ada${n}`, groupId: group.id, approvals: "auto-all" });
  const jo = await client.createAgent({ name: `Jo${n}`, groupId: group.id, approvals: "auto-all", start: false, jobsOnly: true });
  if (kanban) await client.call("PATCH", `/api/groups/${group.id}`, { kanban });
  return { group, ada, jo };
}

/** Everything an agent was sent, as the messages of the "user" side of its conversations, whole and in order. */
function received(events: StoredEvent[]): string[] {
  const out: string[] = [];
  let open = false;
  for (const { event } of events) {
    if (event.type === "message.delta" && event.role === "user") {
      if (open) out[out.length - 1] += event.text;
      else out.push(event.text);
      open = true;
    } else {
      open = false;
    }
  }
  return out.filter((text) => catervasOpening(text) !== null);
}

/** Wait until an agent has been sent a notice holding these words, and give it back. */
async function waitForNotice(agentId: string, words: string): Promise<string> {
  const events = await client.waitForEvents(agentId, (all) => received(all).some((text) => text.includes(words)), 10_000);
  return received(events).find((text) => text.includes(words))!;
}

// The note on what is going on in the workspace, at the end of a conversation's first message, lists the cards given to
// the agent; it is not a notice that a card was given, so it is taken off first.
const noticesFor = async (agentId: string) => received(await client.events(agentId)).map((text) => withoutWorkspaceNote(text).body);

/** The conversation of an agent that a notice holding these words was delivered into. */
async function whereNotice(agentId: string, words: string): Promise<string> {
  const events = await client.waitForEvents(
    agentId,
    (all) => all.some(({ event }) => event.type === "message.delta" && event.role === "user" && event.text.includes(words)),
    10_000,
  );
  return events.find(({ event }) => event.type === "message.delta" && event.role === "user" && event.text.includes(words))!.sessionId!;
}

/** A connector of the agent, the workspace's by default, the way the agent's harness would reach it. */
async function toolsOf(agent: AgentView, connector: string = WORKSPACE_CONNECTOR) {
  const session = await client.newSession(agent.id);
  const servers: { name: string; url: string; headers: { name: string; value: string }[] }[] = JSON.parse(
    await client.ask(agent.id, session.id, "connectors"),
  );
  const server = servers.find((each) => each.name === connector)!;
  const authorization = server.headers.find((h) => h.name === "Authorization")!.value;
  let next = 1;
  return async (name: string, args: Record<string, unknown>): Promise<any> => {
    const response = await fetch(server.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization },
      body: JSON.stringify({ jsonrpc: "2.0", id: next++, method: "tools/call", params: { name, arguments: args } }),
    });
    const result = (await response.json()).result;
    const text = result.content[0].text as string;
    if (result.isError) return { error: text };
    // A tool may answer in a sentence; the board's answer in JSON.
    try {
      return JSON.parse(text);
    } catch {
      return { said: text };
    }
  };
}

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0, notices: { limits: { tickMs: 300 } } }));
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("an agent given a card", () => {
  it("is told in a message when the owner gives it one, with what the card says", async () => {
    const space = await makeWorkspace();
    await client.call<KanbanCardDetail>("POST", `/api/groups/${space.group.id}/kanban/cards`, {
      title: "Chase the late invoices",
      description: "Everything older than 30 days.",
      assignee: space.ada.id,
      dueDate: "2026-12-01",
    });
    const notice = await waitForNotice(space.ada.id, "Chase the late invoices");
    expect(notice).toContain("The person gave you a card");
    expect(notice).toContain("due 2026-12-01");
    expect(notice).toContain("Everything older than 30 days.");
    expect(notice).toContain("move_board_card");
  });

  it("is told when a card it already exists on is given to it later, and not when it takes a card itself", async () => {
    const space = await makeWorkspace();
    const card = await client.call<KanbanCardDetail>("POST", `/api/groups/${space.group.id}/kanban/cards`, { title: "Later for Ada" });
    const call = await toolsOf(space.ada);
    await call("create_board_card", { title: "Ada takes this one", given_to: "me" });
    await client.call("PATCH", `/api/groups/${space.group.id}/kanban/cards/${card.id}`, { assignee: space.ada.id });
    await waitForNotice(space.ada.id, "Later for Ada");
    expect((await noticesFor(space.ada.id)).some((text) => text.includes("Ada takes this one"))).toBe(false);
  });
});

describe("who may give cards to agents", () => {
  it("is only the person: an agent may take a card, or give it to the person or nobody, but never to another agent", async () => {
    const space = await makeWorkspace();
    const ada = await toolsOf(space.ada);
    expect((await ada("read_task_board", {})).whoGivesOutCards).toContain("An agent may give a card to itself");
    expect((await ada("create_board_card", { title: "Ada to Jo", given_to: space.jo.name })).error).toContain("Only the person gives cards to other agents");
    expect((await ada("read_task_board", {})).columns.flatMap((column: { cards: { title: string }[] }) => column.cards.map((card) => card.title))).not.toContain("Ada to Jo");
    expect((await ada("create_board_card", { title: "Ada's own", given_to: "me" })).givenTo).toBe("you");
    expect((await ada("create_board_card", { title: "For the person", given_to: "the person" })).givenTo).toBe("the person");
    expect((await ada("change_board_card", { card: "For the person", given_to: space.jo.name })).error).toContain("Only the person gives cards to other agents");
    await client.call("POST", `/api/groups/${space.group.id}/kanban/cards`, { title: "The person to Ada", assignee: space.ada.id });
    await waitForNotice(space.ada.id, "The person to Ada");
  });

  it("does not tell the agent about its card when the person switched that off", async () => {
    const space = await makeWorkspace({ tellAssignee: false });
    await client.call("POST", `/api/groups/${space.group.id}/kanban/cards`, { title: "Quietly to Ada", assignee: space.ada.id });
    // Switched back on, the next ones are told; the earlier ones never were.
    await client.call("PATCH", `/api/groups/${space.group.id}`, { kanban: { tellAssignee: true } });
    await client.call("POST", `/api/groups/${space.group.id}/kanban/cards`, { title: "Out loud to Ada", assignee: space.ada.id });
    await waitForNotice(space.ada.id, "Out loud to Ada");
    expect((await noticesFor(space.ada.id)).some((text) => text.includes("Quietly to Ada"))).toBe(false);
  });
});

describe("each card in a conversation of its own, by the owner's request of 2026-11-18", () => {
  const card = (space: Workspace, body: Record<string, unknown>) =>
    client.call<KanbanCardDetail>("POST", `/api/groups/${space.group.id}/kanban/cards`, body);
  const titleOf = async (agentId: string, sessionId: string) =>
    (await client.call<{ id: string; title: string | null }[]>("GET", `/api/agents/${agentId}/sessions`)).find((each) => each.id === sessionId)?.title;

  it("gives two unrelated cards to one agent in two conversations, and what the person writes on the first in the first", async () => {
    const space = await makeWorkspace();
    const invoices = await card(space, { title: "Chase the late invoices", assignee: space.ada.id });
    const first = await whereNotice(space.ada.id, "Chase the late invoices");
    await card(space, { title: "Redraw the office plan", assignee: space.ada.id });
    const second = await whereNotice(space.ada.id, "Redraw the office plan");
    expect(second).not.toBe(first);
    expect(await titleOf(space.ada.id, first)).toBe("Card · Chase the late invoices");
    expect(await titleOf(space.ada.id, second)).toBe("Card · Redraw the office plan");

    // What the person writes on the first card goes to the first card's conversation.
    await client.call("POST", `/api/groups/${space.group.id}/kanban/cards/${invoices.id}/comments`, { body: "Start with the largest one." });
    expect(await whereNotice(space.ada.id, "Start with the largest one.")).toBe(first);
  });
});

// Card kcard_4c5aa5ade1: the card given to an agent shows what the agent does with it, its steps and its pull request.
describe("the agent's work, shown on its card", () => {
  const card = (space: Workspace, body: Record<string, unknown>) =>
    client.call<KanbanCardDetail>("POST", `/api/groups/${space.group.id}/kanban/cards`, body);
  const read = (space: Workspace, id: string) => client.call<KanbanCardDetail>("GET", `/api/groups/${space.group.id}/kanban/cards/${id}`);
  const until = async (check: () => Promise<boolean>) => {
    const end = Date.now() + 10_000;
    while (!(await check())) {
      if (Date.now() > end) throw new Error("timed out");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };

  it("says what the agent does in the card's conversation, lists its steps and names the pull request it led to", async () => {
    const space = await makeWorkspace();
    const made = await card(space, { title: "Fix the checkout page", assignee: space.ada.id });
    const sessionId = await whereNotice(space.ada.id, "Fix the checkout page");
    await until(async () => (await read(space, made.id)).work?.state === "idle");
    const first = (await read(space, made.id)).work!;
    expect(first).toMatchObject({ agent: { id: space.ada.id }, sessionId, steps: [], pullRequest: null });

    await client.ask(space.ada.id, sessionId, "plan-steps [x] Find the fault | [>] Fix it | Open a pull request");
    expect((await read(space, made.id)).work!.steps).toEqual([
      { text: "Find the fault", status: "done" },
      { text: "Fix it", status: "in_progress" },
      { text: "Open a pull request", status: "pending" },
    ]);
    // The stand-in says back what it is told, as an agent says the address that `gh pr create` printed.
    await client.ask(space.ada.id, sessionId, "Opened https://github.com/acme/shop/pull/7 and then https://github.com/acme/shop/pull/12");
    expect((await read(space, made.id)).work!.pullRequest).toBe("https://github.com/acme/shop/pull/12");

    // A reply under way in the card's conversation is work on the card.
    await client.prompt(space.ada.id, sessionId, "stream 30 20");
    await until(async () => (await read(space, made.id)).work?.state === "working");
    await until(async () => (await read(space, made.id)).work?.state === "idle");

    // In the board's finished column the card's work is finished.
    const board = await client.call<{ columns: { id: string; name: string }[] }>("GET", `/api/groups/${space.group.id}/kanban`);
    const done = board.columns.find((column) => /done/i.test(column.name))!;
    await client.call("POST", `/api/groups/${space.group.id}/kanban/cards/${made.id}/move`, { columnId: done.id, index: 0 });
    expect((await read(space, made.id)).work!.state).toBe("finished");
  });

  it("says that the work has not started where the agent has no conversation for the card, and shows nothing for a card of nobody", async () => {
    const space = await makeWorkspace({ tellAssignee: false });
    const quiet = await card(space, { title: "Not told to Ada", assignee: space.ada.id });
    expect((await read(space, quiet.id)).work).toMatchObject({ state: "not-started", sessionId: null });
    const nobody = await card(space, { title: "For nobody" });
    expect((await read(space, nobody.id)).work).toBeUndefined();
  });
});

// Card kcard_669f08a4a7: the board's tiles show the same state as the opened card, read for the whole board at once.
describe("the agent's work, as a mark on the board's tiles", () => {
  const card = (space: Workspace, body: Record<string, unknown>) =>
    client.call<KanbanCardDetail>("POST", `/api/groups/${space.group.id}/kanban/cards`, body);
  const marks = async (space: Workspace) => (await client.call<{ cards: Record<string, string> }>("GET", `/api/groups/${space.group.id}/kanban/work`)).cards;
  const until = async (check: () => Promise<boolean>) => {
    const end = Date.now() + 10_000;
    while (!(await check())) {
      if (Date.now() > end) throw new Error("timed out");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };

  it("lists each card with a conversation of its agent, with the state the opened card shows, until the card is finished", async () => {
    const space = await makeWorkspace();
    const made = await card(space, { title: "Write the launch note", assignee: space.ada.id });
    await card(space, { title: "Nobody's card" });
    const sessionId = await whereNotice(space.ada.id, "Write the launch note");
    await until(async () => (await marks(space))[made.id] === "idle");
    expect(Object.keys(await marks(space))).toEqual([made.id]);

    await client.prompt(space.ada.id, sessionId, "stream 30 20");
    await until(async () => (await marks(space))[made.id] === "working");
    await until(async () => (await marks(space))[made.id] === "idle");

    // A reply that ends in an error leaves the card stuck, on the tile as on the opened card.
    await client.ask(space.ada.id, sessionId, "refused 500 Overloaded");
    await until(async () => (await marks(space))[made.id] === "stuck");
    const detail = await client.call<KanbanCardDetail>("GET", `/api/groups/${space.group.id}/kanban/cards/${made.id}`);
    expect(detail.work?.state).toBe("stuck");

    // A finished card needs no mark.
    const board = await client.call<{ columns: { id: string; name: string }[] }>("GET", `/api/groups/${space.group.id}/kanban`);
    const done = board.columns.find((column) => /done/i.test(column.name))!;
    await client.call("POST", `/api/groups/${space.group.id}/kanban/cards/${made.id}/move`, { columnId: done.id, index: 0 });
    expect(await marks(space)).toEqual({});
  });

  it("leaves out a card whose agent has no conversation for it", async () => {
    const space = await makeWorkspace({ tellAssignee: false });
    await card(space, { title: "Not told to Ada", assignee: space.ada.id });
    expect(await marks(space)).toEqual({});
  });
});
