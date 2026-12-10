import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DB_NAME } from "@catervas/core";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type KanbanBoard, type KanbanCardDetail } from "../src/index.js";
import { checkEpicPlan, EPIC_FINAL_CHECK } from "../src/kanban.js";
import { openSqliteFile } from "../src/sql.js";
import { Client, tempHome } from "./helpers.js";

/*
 * Epics (owner, 9 December 2026): one card that holds a whole project, its parts and their tasks, made by an agent in
 * one call after it wrote the spec as a page. Every rule is checked before anything is saved. Parts follow their
 * tasks into Done, and the epic follows its parts.
 */

let client: Client;
let home: string;
let shop: GroupView;
let office: GroupView;
let agent: AgentView;

const board = (groupId: string) => client.call<KanbanBoard>("GET", `/api/groups/${groupId}/kanban`);
const readCard = (groupId: string, id: string) => client.call<KanbanCardDetail>("GET", `/api/groups/${groupId}/kanban/cards/${id}`);
const addCard = (groupId: string, body: Record<string, unknown>) => client.call<KanbanCardDetail>("POST", `/api/groups/${groupId}/kanban/cards`, body);
const change = (groupId: string, id: string, body: Record<string, unknown>) => client.call<KanbanCardDetail>("PATCH", `/api/groups/${groupId}/kanban/cards/${id}`, body);

async function tool(name: string, args: Record<string, unknown>): Promise<any> {
  const servers: { name: string; url: string; headers: { name: string; value: string }[] }[] = await client.connectors(agent.id);
  const server = servers.find((each) => each.name === WORKSPACE_CONNECTOR)!;
  const response = await fetch(server.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: server.headers.find((h) => h.name === "Authorization")!.value,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  const result = (await response.json()).result;
  const text = result.content[0].text as string;
  return result.isError ? { error: text } : JSON.parse(text);
}

/** A small epic as an agent writes it: two parts, three tasks, waits between them. */
const BOOKING = [
  { key: "setup", title: "Foundation" },
  { key: "db", title: "Project setup and database", parent: "setup", done_when: ["npm test passes", "the database has its three tables"] },
  { key: "booking", title: "Booking", waits_for: ["setup"] },
  { key: "slots", title: "Free time slots", parent: "booking", done_when: ["GET /api/slots returns no slot on a Monday"] },
  { key: "page", title: "Booking page", parent: "booking", waits_for: ["slots"], done_when: ["a booking saves one row", "a taken slot is refused"] },
];

beforeAll(async () => {
  home = tempHome();
  client = new Client(await startDaemon({ home, port: 0 }));
  shop = await client.call<GroupView>("POST", "/api/groups", { name: "shop" });
  office = await client.call<GroupView>("POST", "/api/groups", { name: "office" });
  agent = await client.createAgent({ name: "builder", groupId: shop.id });
  await tool("create_page", { name: "Booking site: spec", markdown: "# Goal\n\nCustomers book a grooming slot." });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("an epic made by an agent", () => {
  it("makes the epic, its parts and tasks with their checks and waits, and adds the final check, as a draft", async () => {
    const made = await tool("create_epic", { title: "Booking website", spec_page: "Booking site: spec", description: "A booking site for the shop.", cards: BOOKING });
    expect(made.error).toBeUndefined();
    expect(made.state).toBe("draft");
    expect(made.specPage).toBe("Booking site: spec");
    expect(Object.keys(made.keys).sort()).toEqual(["booking", "check-the-whole-product", "db", "page", "setup", "slots"]);
    expect(made.parts.map((part: { title: string }) => part.title)).toEqual(["Foundation", "Booking", EPIC_FINAL_CHECK]);
    expect(made.tasksDone).toBe("0 of 4");
    // Only the first task can start: the others wait.
    expect(made.readyNow.map((card: { title: string }) => card.title)).toEqual(["Project setup and database"]);
    const page = await readCard(shop.id, made.keys.page);
    expect(page.level).toBe(3);
    expect(page.description).toContain("## Done when\n\n- [ ] a booking saves one row\n- [ ] a taken slot is refused");
    expect(page.waitsFor.map((wait) => wait.id)).toEqual([made.keys.slots]);
    const check = await readCard(shop.id, made.keys["check-the-whole-product"]);
    expect(check.waitsFor.map((wait) => wait.id).sort()).toEqual([made.keys.setup, made.keys.booking].sort());
    const epic = await readCard(shop.id, made.id);
    expect(epic.epic).toMatchObject({ state: "draft", specPage: { name: "Booking site: spec" }, agentId: null });
    expect(epic.description).toBe("A booking site for the shop.");
    // No card is given to anyone while the epic is a draft.
    expect((await board(shop.id)).cards.filter((card) => Object.values(made.keys).includes(card.id)).every((card) => card.assignee === null)).toBe(true);
  });

  it("moves each part to Done when its tasks are, and finishes the epic when its parts are", async () => {
    const made = await tool("create_epic", { title: "Tiny epic", spec_page: "Booking site: spec", cards: [{ key: "a", title: "Only task", done_when: ["it works"] }] });
    await tool("finish_task", { card: made.keys.a, note: "It works." });
    let read = await tool("read_epic", { card: made.id });
    expect(read.readyNow.map((card: { title: string }) => card.title)).toEqual([EPIC_FINAL_CHECK]);
    await tool("finish_task", { card: made.keys["check-the-whole-product"], note: "Every step passed." });
    read = await tool("read_epic", { card: made.id });
    expect(read).toMatchObject({ state: "done", column: "Done", tasksDone: "2 of 2" });
    expect((await readCard(shop.id, made.id)).history.map((line) => line.what)).toContain("finished the epic: every card inside it is done");
  });

  it("refuses a plan that breaks a rule, says what to change, and saves nothing", async () => {
    const before = (await board(shop.id)).cards.length;
    const tries: [Record<string, unknown>[], string][] = [
      [[{ key: "a", title: "No checks" }], "needs \"done_when\""],
      [[{ key: "p", title: "Part" }, { key: "t", title: "Task", parent: "p", done_when: ["x"] }, { key: "deep", title: "Too deep", parent: "t", done_when: ["x"] }], "which is itself a task"],
      [[{ key: "a", title: "A", waits_for: ["ghost"], done_when: ["x"] }], "no card has that key"],
      [[{ key: "p", title: "Part" }, { key: "t", title: "Task", parent: "p", waits_for: ["p"], done_when: ["x"] }], "the part it sits in"],
      // A waits for the part that holds B, and B waits for A: a circle once the part counts as its tasks.
      [[{ key: "a", title: "A", waits_for: ["p"], done_when: ["x"] }, { key: "p", title: "Part" }, { key: "b", title: "B", parent: "p", waits_for: ["a"], done_when: ["x"] }], "in a circle"],
      [[{ key: "a", title: "A", done_when: ["x"] }, { key: "a", title: "Again", done_when: ["x"] }], "Two cards have the key"],
    ];
    for (const [cards, words] of tries) {
      const refused = await tool("create_epic", { title: "Refused epic", spec_page: "Booking site: spec", cards });
      expect(refused.error, words).toContain(words);
    }
    expect((await tool("create_epic", { title: "No spec", spec_page: "A page that is not there", cards: BOOKING })).error).toBeDefined();
    expect((await board(shop.id)).cards.length).toBe(before);
  });
});

describe("the rules of an epic on the board", () => {
  it("keeps an epic on the board, in the code and in the database", async () => {
    const made = await tool("create_epic", { title: "Stays on the board", spec_page: "Booking site: spec", cards: [{ key: "a", title: "A task", done_when: ["x"] }] });
    const host = await addCard(shop.id, { title: "A card of the board" });
    await expect(change(shop.id, made.id, { parentId: host.id })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("is an epic") });
    const db = openSqliteFile(path.join(home, DB_NAME));
    try {
      expect(() => db.prepare(`INSERT INTO kanban_sub_cards (card_id, parent_id) VALUES (?, ?)`).run(made.id, host.id)).toThrow(/epic is a card of the board/);
      expect(() => db.prepare(`INSERT INTO kanban_epics (card_id, state, created_at) VALUES (?, 'draft', 0)`).run(made.keys.a)).toThrow(/epic is a card of the board/);
    } finally {
      db.close();
    }
  });

  it("moves an epic to another workspace with its tree, waits and state, without its agent", async () => {
    const made = await tool("create_epic", { title: "Moving epic", spec_page: "Booking site: spec", cards: BOOKING });
    const db = openSqliteFile(path.join(home, DB_NAME));
    try {
      db.prepare(`UPDATE kanban_epics SET state = 'running', agent_id = ? WHERE card_id = ?`).run(agent.id, made.id);
    } finally {
      db.close();
    }
    await client.call("POST", `/api/groups/${shop.id}/kanban/move-to-workspace`, { toGroupId: office.id, cardIds: [made.id] });
    const moved = await readCard(office.id, made.id);
    expect(moved.epic).toMatchObject({ state: "paused", agentId: null });
    expect((await readCard(office.id, made.keys.page)).waitsFor.map((wait) => wait.id)).toEqual([made.keys.slots]);
    expect((await board(office.id)).cards.find((card) => card.id === made.id)!.epic?.state).toBe("paused");
  });
});

describe("the check of an epic's plan", () => {
  it("puts parts first and adds the final check only when it is missing", () => {
    const plan = checkEpicPlan(BOOKING.map((card) => ({ ...card, doneWhen: card.done_when, waitsFor: card.waits_for })));
    expect(plan.map((card) => card.key)).toEqual(["setup", "booking", "db", "slots", "page", "check-the-whole-product"]);
    const own = checkEpicPlan([{ key: "a", title: "A", doneWhen: ["x"] }, { key: "c", title: "Check the whole product", doneWhen: ["all pass"], waitsFor: ["a"] }]);
    expect(own.map((card) => card.key)).toEqual(["a", "c"]);
  });
});
