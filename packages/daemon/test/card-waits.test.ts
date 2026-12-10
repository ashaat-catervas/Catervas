import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DB_NAME } from "@catervas/core";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type KanbanBoard, type KanbanCardDetail } from "../src/index.js";
import { openSqliteFile } from "../src/sql.js";
import { Client, tempHome } from "./helpers.js";

/*
 * Cards that wait for other cards, for epics (owner, 9 December 2026): a card is ready when every card it waits for
 * is in the board's finished column. The database refuses a wait for the card itself, for a card of another
 * workspace, and a circle of waits.
 */

let client: Client;
let home: string;
let shop: GroupView;
let other: GroupView;
let agent: AgentView;

const board = (groupId: string) => client.call<KanbanBoard>("GET", `/api/groups/${groupId}/kanban`);
const addCard = (groupId: string, body: Record<string, unknown>) => client.call<KanbanCardDetail>("POST", `/api/groups/${groupId}/kanban/cards`, body);
const readCard = (groupId: string, id: string) => client.call<KanbanCardDetail>("GET", `/api/groups/${groupId}/kanban/cards/${id}`);
const change = (groupId: string, id: string, body: Record<string, unknown>) =>
  client.call<KanbanCardDetail>("PATCH", `/api/groups/${groupId}/kanban/cards/${id}`, body);
const moveTo = (groupId: string, id: string, columnId: string) => client.call<KanbanCardDetail>("POST", `/api/groups/${groupId}/kanban/cards/${id}/move`, { columnId });
const columnId = (all: KanbanBoard, name: string) => all.columns.find((each) => each.name === name)!.id;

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

beforeAll(async () => {
  home = tempHome();
  client = new Client(await startDaemon({ home, port: 0 }));
  shop = await client.call<GroupView>("POST", "/api/groups", { name: "shop" });
  other = await client.call<GroupView>("POST", "/api/groups", { name: "office" });
  agent = await client.createAgent({ name: "builder", groupId: shop.id });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("cards that wait, from the dashboard", () => {
  it("waits for cards, shows which are done, and is ready when all are", async () => {
    const database = await addCard(shop.id, { title: "Make the database" });
    const signIn = await addCard(shop.id, { title: "Sign-in" });
    const page = await addCard(shop.id, { title: "Booking page", waitsFor: [database.id, signIn.id] });
    expect(page.waitsFor).toEqual([
      { id: database.id, title: "Make the database", done: false },
      { id: signIn.id, title: "Sign-in", done: false },
    ]);
    expect(page.history.map((line) => line.what)).toContain(`made it wait for "Make the database", "Sign-in"`);
    const done = columnId(await board(shop.id), "Done");
    await moveTo(shop.id, database.id, done);
    expect((await readCard(shop.id, page.id)).waitsFor.map((wait) => wait.done)).toEqual([true, false]);
    await moveTo(shop.id, signIn.id, done);
    const listed = (await board(shop.id)).cards.find((each) => each.id === page.id)!;
    expect(listed.waitsFor.every((wait) => wait.done)).toBe(true);
    // The list replaces the old one, and the history says what changed.
    const changed = await change(shop.id, page.id, { waitsFor: [signIn.id] });
    expect(changed.waitsFor.map((wait) => wait.id)).toEqual([signIn.id]);
    expect(changed.history.map((line) => line.what)).toContain(`made it no longer wait for "Make the database"`);
    expect((await change(shop.id, page.id, { waitsFor: [] })).waitsFor).toEqual([]);
  });

  it("refuses a wait for itself, its own card or sub-card, a circle, or a card of another workspace, in plain words", async () => {
    const epic = await addCard(shop.id, { title: "Booking site" });
    const part = await addCard(shop.id, { title: "Payments", parentId: epic.id });
    const task = await addCard(shop.id, { title: "Take a deposit", parentId: part.id });
    await expect(change(shop.id, task.id, { waitsFor: [task.id] })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("cannot wait for itself") });
    await expect(change(shop.id, task.id, { waitsFor: [epic.id] })).rejects.toMatchObject({ status: 400, message: expect.stringContaining(`sits inside "Booking site"`) });
    await expect(change(shop.id, epic.id, { waitsFor: [task.id] })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("Its sub-cards are part of its own work") });
    await expect(addCard(shop.id, { title: "Refund", parentId: part.id, waitsFor: [part.id] })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("the card it sits inside") });
    const first = await addCard(shop.id, { title: "First" });
    const second = await addCard(shop.id, { title: "Second", waitsFor: [first.id] });
    const third = await addCard(shop.id, { title: "Third", waitsFor: [second.id] });
    await expect(change(shop.id, first.id, { waitsFor: [third.id] })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("in a circle") });
    const elsewhere = await addCard(other.id, { title: "Another workspace's card" });
    await expect(change(shop.id, first.id, { waitsFor: [elsewhere.id] })).rejects.toMatchObject({ status: 404 });
    // A refused change leaves the old waits as they were.
    expect((await readCard(shop.id, second.id)).waitsFor.map((wait) => wait.id)).toEqual([first.id]);
  });

  it("drops the wait when a card it waited for is deleted, and says so in its history", async () => {
    const part = await addCard(shop.id, { title: "Emails" });
    const inner = await addCard(shop.id, { title: "Write the confirmation", parentId: part.id });
    const later = await addCard(shop.id, { title: "Send a test email", waitsFor: [inner.id] });
    await client.call("DELETE", `/api/groups/${shop.id}/kanban/cards/${part.id}`);
    const read = await readCard(shop.id, later.id);
    expect(read.waitsFor).toEqual([]);
    expect(read.history.map((line) => line.what)).toContain(`deleted "Write the confirmation", which it waited for`);
  });

  it("moves waits with the cards, and leaves out a wait for a card that stays", async () => {
    const epic = await addCard(shop.id, { title: "Moving epic" });
    const a = await addCard(shop.id, { title: "Step A", parentId: epic.id });
    const b = await addCard(shop.id, { title: "Step B", parentId: epic.id, waitsFor: [a.id] });
    const stays = await addCard(shop.id, { title: "Stays here" });
    const c = await addCard(shop.id, { title: "Step C", parentId: epic.id, waitsFor: [stays.id] });
    await client.call("POST", `/api/groups/${shop.id}/kanban/move-to-workspace`, { toGroupId: other.id, cardIds: [epic.id] });
    expect((await readCard(other.id, b.id)).waitsFor.map((wait) => wait.id)).toEqual([a.id]);
    expect((await readCard(other.id, c.id)).waitsFor).toEqual([]);
  });
});

describe("the database's own rules for waits", () => {
  function raw<T>(work: (db: ReturnType<typeof openSqliteFile>) => T): T {
    const db = openSqliteFile(path.join(home, DB_NAME));
    try {
      return work(db);
    } finally {
      db.close();
    }
  }
  const wait = (db: ReturnType<typeof openSqliteFile>, cardId: string, waitsFor: string) =>
    db.prepare(`INSERT INTO kanban_card_waits (card_id, waits_for) VALUES (?, ?)`).run(cardId, waitsFor);

  it("refuses a wait for itself, for a card of another workspace, and a circle; deleting a card deletes its waits", async () => {
    const a = await addCard(shop.id, { title: "Raw A" });
    const b = await addCard(shop.id, { title: "Raw B" });
    const there = await addCard(other.id, { title: "Raw there" });
    raw((db) => {
      expect(() => wait(db, a.id, a.id)).toThrow(/wait for itself/);
      expect(() => wait(db, a.id, there.id)).toThrow(/same workspace/);
      wait(db, a.id, b.id);
      expect(() => wait(db, b.id, a.id)).toThrow(/in a circle/);
      db.prepare(`DELETE FROM kanban_cards WHERE id = ?`).run(b.id);
      expect(db.prepare(`SELECT COUNT(*) AS n FROM kanban_card_waits WHERE card_id = ?`).get(a.id)).toEqual({ n: 0 });
    });
  });
});

describe("cards that wait, through an agent's board tools", () => {
  it("makes a card wait by title, reads what it waits for, and sees it ready", async () => {
    const first = await tool("create_board_card", { title: "Set up the project" });
    const next = await tool("create_board_card", { title: "Build the booking form", waits_for: ["Set up the project"] });
    expect(next.waitsFor).toEqual([{ id: first.id, title: "Set up the project", done: false }]);
    expect(next.ready).toBe(false);
    const all = await tool("read_task_board", {});
    const listed = all.columns.flatMap((each: { cards: { id: string }[] }) => each.cards).find((each: { id: string }) => each.id === next.id);
    expect(listed).toMatchObject({ waitsFor: [`Set up the project (${first.id})`], ready: false });
    await tool("move_board_card", { card: first.id, column: "Done" });
    expect((await tool("read_board_card", { card: next.id })).ready).toBe(true);
    const refused = await tool("change_board_card", { card: first.id, waits_for: [next.id] });
    expect(refused.error).toContain("in a circle");
  });
});
