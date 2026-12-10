import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DB_NAME } from "@catervas/core";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type KanbanBoard, type KanbanCardDetail } from "../src/index.js";
import { KANBAN_LIMITS } from "../src/kanban.js";
import { openSqliteFile } from "../src/sql.js";
import { Client, tempHome } from "./helpers.js";

/*
 * Sub-cards: a card of the board may hold smaller cards, and a sub-card may hold its own, three levels deep at most
 * (owner, 9 December 2026, for epics). Every sub-card has a parent of the same
 * workspace, and the database itself refuses one that does not, so that a card and everything under it can travel
 * as one piece. Also the card's new fields that came with the card window: a start day, a priority, its history
 * and its files.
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
const columnId = (all: KanbanBoard, name: string) => all.columns.find((each) => each.name === name)!.id;

/** The workspace connector, the way an agent's harness reaches it. */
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
  other = await client.call<GroupView>("POST", "/api/groups", { name: "other" });
  agent = await client.createAgent({ name: "shopkeeper", groupId: shop.id });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("sub-cards, from the dashboard", () => {
  it("are made inside a card, listed with it in order, and kept out of the board's columns", async () => {
    const parent = await addCard(shop.id, { title: "Launch the spring sale" });
    const first = await addCard(shop.id, { title: "Write the banner", parentId: parent.id });
    const second = await addCard(shop.id, { title: "Email the list", parentId: parent.id, priority: "high" });
    expect(first.parentId).toBe(parent.id);
    const read = await readCard(shop.id, parent.id);
    expect(read.subCardList.map((card) => card.title)).toEqual(["Write the banner", "Email the list"]);
    expect(read.subCards).toEqual({ total: 2, done: 0 });
    expect((await readCard(shop.id, second.id)).parent).toEqual({ id: parent.id, title: "Launch the spring sale" });
    // The board lists every card, sub-cards included, but a column counts only the cards of the board.
    const all = await board(shop.id);
    const toDo = all.columns.find((each) => each.name === "To do")!;
    expect(toDo.count).toBe(1);
    expect(all.cards.filter((card) => card.parentId === null).map((card) => card.title)).toEqual(["Launch the spring sale"]);
    // A sub-card of the card comes right after it.
    expect(all.cards.map((card) => card.title)).toEqual(["Launch the spring sale", "Write the banner", "Email the list"]);
    // A new card of the board goes below the parent, and the sub-cards never take a place in the column.
    const next = await addCard(shop.id, { title: "Order more boxes" });
    expect(next.position).toBe(1);
  });

  it("counts a sub-card done when it is in the board's finished column", async () => {
    const parent = await addCard(shop.id, { title: "Move the warehouse" });
    const sub = await addCard(shop.id, { title: "Book the van", parentId: parent.id });
    await addCard(shop.id, { title: "Pack the shelves", parentId: parent.id });
    const all = await board(shop.id);
    await client.call("POST", `/api/groups/${shop.id}/kanban/cards/${sub.id}/move`, { columnId: columnId(all, "Done") });
    expect((await readCard(shop.id, parent.id)).subCards).toEqual({ total: 2, done: 1 });
    // Moving a sub-card does not move it out of its card, nor give it a place in the column.
    const moved = await readCard(shop.id, sub.id);
    expect(moved.parentId).toBe(parent.id);
    expect((await board(shop.id)).columns.find((each) => each.name === "Done")!.count).toBe(0);
  });

  it("holds a third level, and refuses a fourth, a card inside itself or inside its own sub-card, in plain words", async () => {
    const parent = await addCard(shop.id, { title: "Redo the shop window" });
    const sub = await addCard(shop.id, { title: "Buy paint", parentId: parent.id });
    const third = await addCard(shop.id, { title: "Pick a colour", parentId: sub.id });
    expect(third.parentId).toBe(sub.id);
    expect(third.level).toBe(3);
    expect((await readCard(shop.id, sub.id)).subCardList.map((each) => each.id)).toEqual([third.id]);
    expect((await readCard(shop.id, parent.id)).subCardList[0]!.subCards).toEqual({ total: 1, done: 0 });
    // The board's page brings every level under its cards.
    expect((await board(shop.id)).cards.map((each) => each.id)).toEqual(expect.arrayContaining([parent.id, sub.id, third.id]));
    await expect(addCard(shop.id, { title: "Too deep", parentId: third.id })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining(`already on the third level`),
    });
    const lone = await addCard(shop.id, { title: "A card alone" });
    await expect(change(shop.id, lone.id, { parentId: lone.id })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("inside itself") });
    // A card cannot go inside a card under it.
    await expect(change(shop.id, parent.id, { parentId: third.id })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("one of its own sub-cards") });
    // A card with two levels under it would reach a fourth level inside another card.
    await expect(change(shop.id, parent.id, { parentId: lone.id })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("deeper than the third level") });
    // A card with one level under it fits inside a card of the board.
    const box = await addCard(shop.id, { title: "A box" });
    await addCard(shop.id, { title: "In the box", parentId: box.id });
    expect((await change(shop.id, box.id, { parentId: lone.id })).parentId).toBe(lone.id);
    // A parent from another workspace is not found on this board.
    const elsewhere = await addCard(other.id, { title: "Another workspace's card" });
    await expect(addCard(shop.id, { title: "Wrong workspace", parentId: elsewhere.id })).rejects.toMatchObject({ status: 404 });
  });

  it("puts a card inside another and takes it out again, keeping its id, comments and history", async () => {
    const parent = await addCard(shop.id, { title: "Plan the opening party" });
    const card = await addCard(shop.id, { title: "Hire a band" });
    await client.call("POST", `/api/groups/${shop.id}/kanban/cards/${card.id}/comments`, { body: "Ask the jazz trio first." });
    const inside = await change(shop.id, card.id, { parentId: parent.id });
    expect(inside.parentId).toBe(parent.id);
    expect((await board(shop.id)).cards.filter((each) => each.parentId === null).some((each) => each.id === card.id)).toBe(false);
    const out = await change(shop.id, card.id, { parentId: null });
    expect(out.id).toBe(card.id);
    expect(out.parentId).toBeNull();
    expect(out.comments.map((comment) => comment.body)).toEqual(["Ask the jazz trio first."]);
    expect(out.history.map((line) => line.what)).toEqual([`put it inside "Plan the opening party"`, `took it out of "Plan the opening party", making it a card of the board`]);
    expect((await readCard(shop.id, parent.id)).history.map((line) => line.what)).toEqual([`added the sub-card "Hire a band"`, `took out the sub-card "Hire a band"`]);
    // Back on the board, it is at the bottom of its column.
    const all = await board(shop.id);
    const column = all.cards.filter((each) => each.columnId === out.columnId && each.parentId === null);
    expect(column.at(-1)!.id).toBe(card.id);
    expect(column.map((each) => each.position)).toEqual(column.map((_, index) => index));
  });

  it("deletes a card's sub-cards with it, and leaves the other cards in order", async () => {
    const parent = await addCard(shop.id, { title: "Old promotion" });
    const subs = await Promise.all(["One", "Two", "Three"].map((title) => addCard(shop.id, { title, parentId: parent.id })));
    await client.call("POST", `/api/groups/${shop.id}/kanban/cards/${subs[0]!.id}/comments`, { body: "A comment that goes too." });
    await client.call("DELETE", `/api/groups/${shop.id}/kanban/cards/${parent.id}`);
    const all = await board(shop.id);
    for (const card of [parent, ...subs]) expect(all.cards.some((each) => each.id === card.id)).toBe(false);
    const db = openSqliteFile(path.join(home, DB_NAME));
    try {
      const left = db.prepare(`SELECT COUNT(*) AS n FROM kanban_comments WHERE card_id = ?`).get(subs[0]!.id) as { n: number };
      expect(left.n).toBe(0);
    } finally {
      db.close();
    }
    const toDo = all.cards.filter((each) => each.columnId === columnId(all, "To do") && each.parentId === null);
    expect(toDo.map((each) => each.position)).toEqual(toDo.map((_, index) => index));
  });

  it("keeps a start day and a priority, and writes what changed in the card's history", async () => {
    const card = await addCard(shop.id, { title: "Count the stock", startDate: "2026-12-01", priority: "normal" });
    expect(card).toMatchObject({ startDate: "2026-12-01", priority: "normal" });
    const changed = await change(shop.id, card.id, { priority: "urgent", dueDate: "2026-12-05", startDate: null, assignee: "owner" });
    expect(changed).toMatchObject({ priority: "urgent", dueDate: "2026-12-05", startDate: null });
    const all = await board(shop.id);
    await client.call("POST", `/api/groups/${shop.id}/kanban/cards/${card.id}/move`, { columnId: columnId(all, "Doing") });
    const read = await readCard(shop.id, card.id);
    expect(read.history.map((line) => line.what)).toEqual([
      "gave it to the Owners",
      "took away its start day",
      "set its due day to 2026-12-05",
      "set its priority to Urgent",
      "moved it from To do to Doing",
    ]);
    expect(read.history.every((line) => line.by === null || line.by.kind === "person")).toBe(true);
    await expect(change(shop.id, card.id, { startDate: "2026-13-01" })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("start day") });
    await expect(change(shop.id, card.id, { priority: "soon" })).rejects.toMatchObject({ status: 400 });
  });

  it("attaches a file to a card, and takes it off again without deleting the file", async () => {
    const send = (groupId: string, cardId: string, name: string, body: string) =>
      fetch(`${client.daemon.url}/api/groups/${groupId}/kanban/cards/${cardId}/files?name=${encodeURIComponent(name)}`, {
        method: "POST",
        headers: { authorization: `Bearer ${client.daemon.token}`, "content-type": "application/octet-stream" },
        body,
      });
    const card = await addCard(shop.id, { title: "Check the prices" });
    const response = await send(shop.id, card.id, "price list.txt", "Boxes: 2 dollars");
    expect(response.status).toBe(201);
    const attached = (await response.json()) as KanbanCardDetail;
    expect(attached.files.map((each) => [each.name, each.type])).toEqual([["price list.txt", "text/plain"]]);
    const file = attached.files[0]!;
    expect((await board(shop.id)).cards.find((each) => each.id === card.id)!.fileCount).toBe(1);
    // The same file attached to a second card by its id.
    const second = await addCard(shop.id, { title: "Print the prices" });
    const again = await client.call<KanbanCardDetail>("POST", `/api/groups/${shop.id}/kanban/cards/${second.id}/files`, { fileId: file.id });
    expect(again.files.map((each) => each.id)).toEqual([file.id]);
    const off = await client.call<KanbanCardDetail>("DELETE", `/api/groups/${shop.id}/kanban/cards/${card.id}/files/${file.id}`);
    expect(off.files).toEqual([]);
    expect(off.history.map((line) => line.what)).toEqual([`attached the file "price list.txt"`, `took the file "price list.txt" off it`]);
    expect((await readCard(shop.id, second.id)).files).toHaveLength(1);
    // A program is not a kind of file a card holds.
    expect((await send(shop.id, card.id, "run.exe", "MZ")).status).toBe(415);
    // A file of another workspace cannot be attached by its id.
    const theirCard = await addCard(other.id, { title: "Theirs" });
    const theirs = (await (await send(other.id, theirCard.id, "x.txt", "x")).json()) as KanbanCardDetail;
    await expect(client.call("POST", `/api/groups/${shop.id}/kanban/cards/${card.id}/files`, { fileId: theirs.files[0]!.id })).rejects.toMatchObject({ status: 404 });
  });

  it("lets a board hold ten thousand cards, sub-cards included", () => {
    expect(KANBAN_LIMITS.cards).toBe(10_000);
  });
});

describe("the database's own rules for sub-cards", () => {
  /** Write to the database directly, as a fault in the code could, past every check in kanban.ts. */
  function raw<T>(work: (db: ReturnType<typeof openSqliteFile>) => T): T {
    const db = openSqliteFile(path.join(home, DB_NAME));
    try {
      return work(db);
    } finally {
      db.close();
    }
  }
  /** A card written directly, and the row that puts it inside its parent. */
  const insert = (db: ReturnType<typeof openSqliteFile>, id: string, groupId: string, column: string, parentId: string) => {
    db.prepare(`INSERT INTO kanban_cards (id, owner_id, group_id, column_id, title, position, created_at, updated_at) VALUES (?, 'owner', ?, ?, ?, 0, 0, 0)`).run(id, groupId, column, id);
    db.prepare(`INSERT INTO kanban_sub_cards (card_id, parent_id) VALUES (?, ?)`).run(id, parentId);
  };
  const inside = (db: ReturnType<typeof openSqliteFile>, cardId: string, parentId: string) =>
    db.prepare(`INSERT INTO kanban_sub_cards (card_id, parent_id) VALUES (?, ?)`).run(cardId, parentId);

  it("deletes a card's sub-cards with it, at every level, even when the card is deleted directly", async () => {
    const parent = await addCard(shop.id, { title: "Deleted directly" });
    const sub = await addCard(shop.id, { title: "Goes too", parentId: parent.id });
    const third = await addCard(shop.id, { title: "Goes as well", parentId: sub.id });
    raw((db) => {
      db.prepare(`DELETE FROM kanban_cards WHERE id = ?`).run(parent.id);
      for (const id of [sub.id, third.id]) {
        expect(db.prepare(`SELECT COUNT(*) AS n FROM kanban_cards WHERE id = ?`).get(id)).toEqual({ n: 0 });
        expect(db.prepare(`SELECT COUNT(*) AS n FROM kanban_sub_cards WHERE card_id = ?`).get(id)).toEqual({ n: 0 });
      }
    });
  });

  it("refuses a sub-card whose parent does not exist, or sits in another workspace", async () => {
    const mine = await addCard(shop.id, { title: "A parent here" });
    const theirs = await addCard(other.id, { title: "A parent there" });
    raw((db) => {
      expect(() => insert(db, "kcard_noparent", shop.id, mine.columnId, "kcard_missing")).toThrow(/same workspace|FOREIGN KEY/);
      expect(() => insert(db, "kcard_wrongplace", shop.id, mine.columnId, theirs.id)).toThrow(/same workspace/);
      expect(() => inside(db, mine.id, theirs.id)).toThrow(/same workspace/);
    });
  });

  it("allows a third level, and refuses a fourth, a card inside itself and a circle", async () => {
    const parent = await addCard(shop.id, { title: "Level one" });
    const sub = await addCard(shop.id, { title: "Level two", parentId: parent.id });
    const lone = await addCard(shop.id, { title: "On its own" });
    raw((db) => {
      insert(db, "kcard_level3", shop.id, parent.columnId, sub.id);
      expect(() => insert(db, "kcard_level4", shop.id, parent.columnId, "kcard_level3")).toThrow(/three levels deep/);
      expect(() => inside(db, lone.id, lone.id)).toThrow(/inside itself/);
      // The card with two levels under it would put its deepest card on the fourth level.
      expect(() => inside(db, parent.id, lone.id)).toThrow(/three levels deep/);
      // A card put inside a card under it would make a circle.
      expect(() => inside(db, parent.id, "kcard_level3")).toThrow(/one of its own sub-cards/);
      // A sub-card moved to another parent by changing its row is checked the same way.
      expect(() => db.prepare(`UPDATE kanban_sub_cards SET parent_id = card_id WHERE card_id = ?`).run(sub.id)).toThrow(/inside itself/);
      expect(() => db.prepare(`UPDATE kanban_sub_cards SET parent_id = 'kcard_level3' WHERE card_id = ?`).run(sub.id)).toThrow(/one of its own sub-cards/);
      db.prepare(`DELETE FROM kanban_cards WHERE id = 'kcard_level3'`).run();
    });
  });

  it("takes a card's sub-cards along when the card moves to another workspace, at every level", async () => {
    const parent = await addCard(shop.id, { title: "Travelling card" });
    const sub = await addCard(shop.id, { title: "Travelling sub-card", parentId: parent.id });
    const third = await addCard(shop.id, { title: "Travelling third level", parentId: sub.id });
    raw((db) => {
      db.prepare(`UPDATE kanban_cards SET group_id = ? WHERE id = ?`).run(other.id, parent.id);
      const row = db.prepare(`SELECT k.group_id, s.parent_id FROM kanban_cards k JOIN kanban_sub_cards s ON s.card_id = k.id WHERE k.id = ?`).get(sub.id) as { group_id: string; parent_id: string };
      expect(row).toEqual({ group_id: other.id, parent_id: parent.id });
      expect(db.prepare(`SELECT group_id FROM kanban_cards WHERE id = ?`).get(third.id)).toEqual({ group_id: other.id });
      // A sub-card on its own cannot be moved away from its parent.
      expect(() => db.prepare(`UPDATE kanban_cards SET group_id = ? WHERE id = ?`).run(shop.id, sub.id)).toThrow(/same workspace/);
      // Put back as it was, so that the board's own column of this workspace still holds it.
      db.prepare(`UPDATE kanban_cards SET group_id = ? WHERE id = ?`).run(shop.id, parent.id);
    });
  });
});

describe("sub-cards, through an agent's board tools", () => {
  it("makes a sub-card, reads it under its card, moves it, and takes it out", async () => {
    const parent = await tool("create_board_card", { title: "Refresh the website", priority: "high" });
    expect(parent.priority).toBe("High");
    const sub = await tool("create_board_card", { title: "New photos", inside: parent.id, given_to: "me", start: "2026-12-02" });
    expect(sub.insideCard).toEqual({ id: parent.id, title: "Refresh the website" });
    expect(sub.start).toBe("2026-12-02");
    const read = await tool("read_board_card", { card: parent.id });
    expect(read.subCards).toEqual({ done: "0 of 1", cards: [{ id: sub.id, title: "New photos", column: "To do", givenTo: "you", due: null }] });
    expect(read.history.map((line: { what: string; by: string }) => [line.what, line.by])).toEqual([[`added the sub-card "New photos"`, "you"]]);
    const moved = await tool("move_board_card", { card: sub.id, column: "Done" });
    expect(moved.column).toBe("Done");
    const all = await tool("read_task_board", {});
    const toDo = all.columns.find((each: { name: string }) => each.name === "To do");
    const listed = toDo.cards.find((each: { id: string }) => each.id === parent.id);
    expect(listed.subCards.done).toBe("1 of 1");
    // Sub-cards are not listed as cards of their columns.
    const done = all.columns.find((each: { name: string }) => each.name === "Done");
    expect(done.cards.some((each: { id: string }) => each.id === sub.id)).toBe(false);
    const out = await tool("change_board_card", { card: sub.id, inside: "the board" });
    expect(out.insideCard).toBeUndefined();
  });

  it("makes a sub-card inside a sub-card, lists it under both, and refuses a fourth level with what to do instead", async () => {
    const parent = await tool("create_board_card", { title: "Hold a workshop" });
    const sub = await tool("create_board_card", { title: "Find a room", inside: parent.id });
    const third = await tool("create_board_card", { title: "Call the hotel", inside: sub.id });
    expect(third.insideCard).toEqual({ id: sub.id, title: "Find a room" });
    const read = await tool("read_board_card", { card: parent.id });
    expect(read.subCards.cards).toEqual([{ id: sub.id, title: "Find a room", column: "To do", givenTo: null, due: null, subCards: { done: "0 of 1" } }]);
    const all = await tool("read_task_board", {});
    const listed = all.columns.flatMap((each: { cards: { id: string }[] }) => each.cards).find((each: { id: string }) => each.id === parent.id);
    expect(listed.subCards.cards[0].subCards).toEqual({ done: "0 of 1", cards: [{ id: third.id, title: "Call the hotel", column: "To do", givenTo: null, due: null }] });
    const refused = await tool("create_board_card", { title: "Ask for a quote", inside: third.id });
    expect(refused.error).toContain(`Put it inside "Find a room" instead`);
  });
});
