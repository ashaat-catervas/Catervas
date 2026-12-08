import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catervasOpening, type StoredEvent } from "@catervas/core";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type KanbanBoard, type KanbanCardDetail } from "../src/index.js";
import { KANBAN_INSTRUCTIONS, KANBAN_TOOLS } from "../src/kanban-mcp.js";
import { Client, tempHome } from "./helpers.js";

/*
 * Questions for the person on Waiting on you. The owner asked on 2026-11-23 that every question or decision an
 * agent has for them go on Waiting on you instead of inside a page, and that each be answered right there: in
 * their own words, by a choice, by yes or no, or by a button that says a task is done. The answer goes back to
 * the conversation the agent asked from.
 */

let client: Client;
let counter = 0;

async function workspace(): Promise<{ group: GroupView; ada: AgentView }> {
  const n = ++counter;
  const group = await client.call<GroupView>("POST", "/api/groups", { name: `Asks ${n}` });
  const ada = await client.createAgent({ name: `Ada${n}`, groupId: group.id, approvals: "auto-all" });
  return { group, ada };
}

/** The workspace connector of an agent, called from one of its conversations, as its harness would. */
async function toolsIn(agent: AgentView) {
  const session = await client.newSession(agent.id);
  const servers: { name: string; url: string; headers: { name: string; value: string }[] }[] = JSON.parse(
    await client.ask(agent.id, session.id, "connectors"),
  );
  const server = servers.find((each) => each.name === WORKSPACE_CONNECTOR)!;
  const authorization = server.headers.find((h) => h.name === "Authorization")!.value;
  let next = 1;
  const call = async (name: string, args: Record<string, unknown>): Promise<any> => {
    const response = await fetch(server.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization,
        "x-catervas-conversation": session.id,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: next++, method: "tools/call", params: { name, arguments: args } }),
    });
    const result = (await response.json()).result;
    const text = result.content[0].text as string;
    return result.isError ? { error: text } : JSON.parse(text);
  };
  return { call, session: session.id };
}

function received(events: StoredEvent[]): { text: string; sessionId: string | null }[] {
  const out: { text: string; sessionId: string | null }[] = [];
  let open = false;
  for (const { event, sessionId } of events) {
    if (event.type === "message.delta" && event.role === "user") {
      if (open) out[out.length - 1]!.text += event.text;
      else out.push({ text: event.text, sessionId: sessionId ?? null });
      open = true;
    } else open = false;
  }
  return out.filter((each) => catervasOpening(each.text) !== null);
}

async function noticeWith(agentId: string, words: string) {
  const events = await client.waitForEvents(agentId, (all) => received(all).some((each) => each.text.includes(words)), 10_000);
  return received(events).find((each) => each.text.includes(words))!;
}

const board = (groupId: string) => client.call<KanbanBoard>("GET", `/api/groups/${groupId}/kanban`);
const answer = (groupId: string, cardId: string, body: Record<string, unknown>) =>
  client.call<KanbanCardDetail>("POST", `/api/groups/${groupId}/kanban/cards/${cardId}/answer`, body);
/** The status with which an answer is refused. */
const refusal = (groupId: string, cardId: string, body: Record<string, unknown>) =>
  answer(groupId, cardId, body).then(
    () => ({ status: 200 }),
    (error: { status: number }) => ({ status: error.status }),
  );

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0, notices: { limits: { tickMs: 300 } } }));
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("a question an agent asks the person", () => {
  it("becomes a card given to the person, and the answer goes back to the conversation that asked", async () => {
    const { group, ada } = await workspace();
    const { call, session } = await toolsIn(ada);
    const asked = await call("ask_the_person", {
      question: "Which plan should the launch page lead with?",
      kind: "choice",
      choices: ["Free", "Team", "Business"],
      details: "The page is [[nothing yet]] — the Team plan sells best.",
    });
    expect(asked.error).toBeUndefined();
    expect(asked.question).toMatchObject({ kind: "choice", choices: ["Free", "Team", "Business"], answer: "not answered yet" });

    const card = (await board(group.id)).cards.find((each) => each.id === asked.id)!;
    expect(card.assignee).toEqual({ kind: "owner" });
    expect(card.ask).toMatchObject({ kind: "choice", askedBy: { id: ada.id, name: ada.name }, answer: null });

    const answered = await answer(group.id, card.id, { choices: ["Team"], text: "Mention the yearly price too." });
    expect(answered.ask!.answer).toMatchObject({ choices: ["Team"], text: "Mention the yearly price too." });
    expect(answered.comments.at(-1)!.body).toBe("Answer: Team\n\nNote: Mention the yearly price too.");
    const after = await board(group.id);
    expect(after.columns.find((each) => each.id === after.cards.find((one) => one.id === card.id)!.columnId)!.name).toBe("Done");

    const notice = await noticeWith(ada.id, "Mention the yearly price too.");
    expect(notice.sessionId).toBe(session);
    expect(notice.text).toContain("Which plan should the launch page lead with?");
    expect(notice.text).toContain("Answer: Team");

    // The agent reads the answer on the card too.
    const read = await call("read_board_card", { card: card.id });
    expect(read.question.answer).toMatchObject({ picked: ["Team"], note: "Mention the yearly price too." });
  });

  it("is shown in the chat it was asked from too, as the board's card, answered once from either place", async () => {
    const { group, ada } = await workspace();
    const { call, session } = await toolsIn(ada);
    const asked = await call("ask_the_person", { question: "May I order the new labels?", kind: "yes-no" });
    expect(asked.next).toMatch(/in this chat too/);
    // The chat marks where it was asked with the card's id, and reads the card itself for the question and answer.
    const marks = (await client.events(ada.id)).filter((stored) => stored.event.type === "card.asked");
    expect(marks.map((stored) => ({ sessionId: stored.sessionId, event: stored.event }))).toEqual([
      { sessionId: session, event: { type: "card.asked", groupId: group.id, cardId: asked.id } },
    ]);
    await answer(group.id, asked.id, { choices: ["Yes"] });
    // Answered from the chat's card or from Waiting on you, it is the same card: a second answer is refused.
    expect((await refusal(group.id, asked.id, { choices: ["No"] })).status).toBe(409);
    expect((await noticeWith(ada.id, "Answer: Yes")).sessionId).toBe(session);
  });

  it("takes only an answer the question offers, and only one", async () => {
    const { group, ada } = await workspace();
    const { call } = await toolsIn(ada);
    const yesNo = await call("ask_the_person", { question: "May I spend up to $20 on a domain?", kind: "yes-no" });
    expect((await refusal(group.id, yesNo.id, { choices: ["Maybe"] })).status).toBe(400);
    expect((await refusal(group.id, yesNo.id, { choices: ["Yes", "No"] })).status).toBe(400);
    expect((await refusal(group.id, yesNo.id, {})).status).toBe(400);
    await answer(group.id, yesNo.id, { choices: ["Yes"] });
    expect((await refusal(group.id, yesNo.id, { choices: ["No"] })).status).toBe(409);

    const words = await call("ask_the_person", { question: "What should the bot be called?", kind: "text" });
    expect((await refusal(group.id, words.id, { text: "  " })).status).toBe(400);
    expect((await answer(group.id, words.id, { text: "Penny" })).comments.at(-1)!.body).toBe("Answer: Penny");

    const several = await call("ask_the_person", { question: "Which channels?", kind: "choice", choices: ["Email", "Chat", "Phone"], multiple: true });
    expect((await answer(group.id, several.id, { choices: ["Email", "Chat"] })).ask!.answer!.choices).toEqual(["Email", "Chat"]);

    expect((await call("ask_the_person", { question: "Pick one", kind: "choice", choices: ["Only"] })).error).toContain("at least two");
    expect((await call("ask_the_person", { question: "Huh", kind: "maybe" })).error).toContain('"kind"');
  });

  it("takes the person's own words in place of the choices, and tells the agent so (owner, 7 December 2026)", async () => {
    const { group, ada } = await workspace();
    const { call, session } = await toolsIn(ada);
    const plan = await call("ask_the_person", { question: "Which plan should lead?", kind: "choice", choices: ["Free", "Team"] });
    // Neither a choice nor words is still no answer.
    expect((await refusal(group.id, plan.id, { text: "   " })).status).toBe(400);
    const answered = await answer(group.id, plan.id, { text: "Neither: lead with the trial." });
    expect(answered.ask!.answer).toMatchObject({ choices: [], text: "Neither: lead with the trial." });
    expect(answered.comments.at(-1)!.body).toBe("Answer, in their own words instead of the choices offered: Neither: lead with the trial.");
    const notice = await noticeWith(ada.id, "Neither: lead with the trial.");
    expect(notice.sessionId).toBe(session);
    expect(notice.text).toContain("in their own words instead of the choices offered");
    const read = await call("read_board_card", { card: plan.id });
    expect(read.question.answer).toMatchObject({ text: "Neither: lead with the trial." });
    expect(read.question.answer.picked).toBeUndefined();

    const yesNo = await call("ask_the_person", { question: "May I spend $20 on a domain?", kind: "yes-no" });
    expect((await answer(group.id, yesNo.id, { text: "Only up to $12." })).comments.at(-1)!.body).toContain("Only up to $12.");
  });

  it("has a button for a task only the person can do, which tells the agent it is done", async () => {
    const { group, ada } = await workspace();
    const { call, session } = await toolsIn(ada);
    const asked = await call("ask_the_person", {
      question: "Please make a Discord app for the support bot",
      kind: "action",
      button: "I made the Discord app",
      details: "Open the Discord developer portal and make an app called Support.",
    });
    expect(asked.question).toMatchObject({ kind: "action", button: "I made the Discord app" });
    expect(asked.column).toBe("To do");
    const done = await call("ask_the_person", { question: "Is the logo final?", kind: "yes-no", column: "Doing" });
    expect(done.column).toBe("Doing");
    await answer(group.id, asked.id, { text: "It is called Support Bot." });
    const notice = await noticeWith(ada.id, "It is called Support Bot.");
    expect(notice.sessionId).toBe(session);
    expect(notice.text).toContain("Done: I made the Discord app");
  });
});

describe("an ordinary card given to the person", () => {
  it("passes the person's reply and their marking it done to the agent that made it", async () => {
    const { group, ada } = await workspace();
    const { call, session } = await toolsIn(ada);
    const made = await call("create_board_card", { title: "Check the new pricing page", given_to: "the person" });
    await client.call("POST", `/api/groups/${group.id}/kanban/cards/${made.id}/comments`, { body: "The second table is too wide." });
    const reply = await noticeWith(ada.id, "The second table is too wide.");
    expect(reply.sessionId).toBe(session);

    const done = await answer(group.id, made.id, {});
    expect(done.ask).toMatchObject({ kind: "none" });
    expect(done.comments.at(-1)!.body).toBe("Marked as done.");
    expect((await noticeWith(ada.id, "as done")).sessionId).toBe(session);

    // Moved back to work, it waits on the person again.
    const todo = (await board(group.id)).columns.find((each) => each.name === "To do")!;
    await client.call("POST", `/api/groups/${group.id}/kanban/cards/${made.id}/move`, { columnId: todo.id });
    expect((await board(group.id)).cards.find((each) => each.id === made.id)!.ask).toBeNull();
  });
});

describe("what agents are told", () => {
  it("tells agents to put questions for the person on Waiting on you, never inside a page", () => {
    expect(KANBAN_INSTRUCTIONS).toContain("Questions for the person go on Waiting on you, never inside a page.");
    expect(KANBAN_TOOLS.map((tool) => tool.name)).toContain("ask_the_person");
  });
});

// The owner asked on 2026-11-23 that what they do on a card reach someone even when the agent that gave it has left.
describe("a card whose agent has left the workspace", () => {
  /**
   * A workspace whose agent, Ada, will leave; with `jobsAgent`, beside an agent that only runs jobs, made first.
   * Once Ada has left, the person makes the workspace's next agent, Bo, which hears what is done on Ada's cards.
   */
  async function pair(jobsAgent = false) {
    const n = ++counter;
    const group = await client.call<GroupView>("POST", "/api/groups", { name: `Left ${n}` });
    if (jobsAgent) await client.createAgent({ name: `Jo${n}`, groupId: group.id, approvals: "auto-all", start: false, jobsOnly: true });
    const ada = await client.createAgent({ name: `Ada${n}`, groupId: group.id, approvals: "auto-all" });
    const next = () => client.createAgent({ name: `Bo${n}`, groupId: group.id, approvals: "auto-all" });
    return { group, ada, next };
  }

  it("sends the answer to the workspace's agent", async () => {
    const { group, ada, next } = await pair();
    const { call } = await toolsIn(ada);
    const asked = await call("ask_the_person", { question: "Shall we ship on Friday?", kind: "yes-no", details: "Everything is tested." });
    await client.call("DELETE", `/api/agents/${ada.id}`);
    const bo = await next();
    const card = (await board(group.id)).cards.find((each) => each.id === asked.id)!;
    expect(card.answerGoesTo).toEqual({ id: bo.id, name: bo.name, because: "agent" });
    await answer(group.id, asked.id, { choices: ["Yes"] });
    const notice = await noticeWith(bo.id, "Shall we ship on Friday?");
    expect(notice.text).toContain(`${ada.name} asked it and is no longer in the workspace, so it comes to you as the workspace's agent.`);
    expect(notice.text).toContain("Answer: Yes");
    expect(notice.text).toContain("Everything is tested.");
  });

  it("sends a reply and the card's being done to the workspace's agent", async () => {
    const { group, ada, next } = await pair();
    const { call } = await toolsIn(ada);
    const made = await call("create_board_card", { title: "Renew the certificate", given_to: "the person" });
    await client.call("DELETE", `/api/agents/${ada.id}`);
    const bo = await next();
    const card = (await board(group.id)).cards.find((each) => each.id === made.id)!;
    expect(card.answerGoesTo).toEqual({ id: bo.id, name: bo.name, because: "agent" });
    await client.call("POST", `/api/groups/${group.id}/kanban/cards/${made.id}/comments`, { body: "It expires in May." });
    const reply = await noticeWith(bo.id, "It expires in May.");
    expect(reply.text).toContain("so it comes to you as the workspace's agent");
    await answer(group.id, made.id, {});
    expect((await noticeWith(bo.id, "marked as done the card")).sessionId).toBe(reply.sessionId);
  });

  it("sends the answer to the workspace's agent, not to one that only runs jobs made before it", async () => {
    const { group, ada, next } = await pair(true);
    const { call } = await toolsIn(ada);
    const asked = await call("ask_the_person", { question: "Which day?", kind: "text" });
    await client.call("DELETE", `/api/agents/${ada.id}`);
    const bo = await next();
    const card = (await board(group.id)).cards.find((each) => each.id === asked.id)!;
    expect(card.answerGoesTo).toEqual({ id: bo.id, name: bo.name, because: "agent" });
  });

  it("names the agent that asked while it is still there, and nobody for a card a person made", async () => {
    const { group, ada } = await pair();
    const { call } = await toolsIn(ada);
    const asked = await call("ask_the_person", { question: "Which colour?", kind: "text" });
    const mine = await client.call<KanbanCardDetail>("POST", `/api/groups/${group.id}/kanban/cards`, { title: "My own reminder", assignee: "owner" });
    const cards = (await board(group.id)).cards;
    expect(cards.find((each) => each.id === asked.id)!.answerGoesTo).toEqual({ id: ada.id, name: ada.name, because: "asked" });
    expect(cards.find((each) => each.id === mine.id)!.answerGoesTo).toBeNull();
  });
});
