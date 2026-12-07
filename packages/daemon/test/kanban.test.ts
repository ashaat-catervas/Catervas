import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type KanbanBoard, type KanbanCardDetail } from "../src/index.js";
import { Client, tempHome } from "./helpers.js";

/*
 * A workspace's board of cards ("Board" to people, "kanban" in the code): what
 * the owner does from the dashboard, and what an agent does through the tools
 * of its catervas-workspace connection.
 */

let client: Client;
let billing: GroupView;
let website: GroupView;
/** In the billing workspace. */
let alice: AgentView;
let bob: AgentView;
/** In the website workspace. */
let carol: AgentView;

interface Server {
  name: string;
  url: string;
  headers: { name: string; value: string }[];
}

/** The workspace connector, the way the agent's harness would reach it. */
class Mcp {
  private next = 1;
  constructor(
    readonly url: string,
    readonly authorization: string,
  ) {}

  static async of(agent: AgentView): Promise<Mcp> {
    const servers: Server[] = await client.connectors(agent.id);
    const server = servers.find((each) => each.name === WORKSPACE_CONNECTOR);
    if (!server) throw new Error(`${agent.name} was not given the workspace connector.`);
    return new Mcp(server.url, server.headers.find((h) => h.name === "Authorization")!.value);
  }

  async rpc(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: this.authorization },
      body: JSON.stringify({ jsonrpc: "2.0", id: this.next++, method, params }),
    });
    const body = await response.json();
    if (body.error) throw new Error(body.error.message);
    return body.result;
  }

  /** Call a tool; a refusal comes back as `{ error }`. */
  async call(name: string, args: Record<string, unknown> = {}): Promise<any> {
    const result = await this.rpc("tools/call", { name, arguments: args });
    const text = result.content[0].text as string;
    return result.isError ? { error: text } : JSON.parse(text);
  }
}

const board = (groupId: string) => client.call<KanbanBoard>("GET", `/api/groups/${groupId}/kanban`);
const titles = (all: KanbanBoard, columnName: string) => {
  const column = all.columns.find((each) => each.name === columnName)!;
  return all.cards.filter((card) => card.columnId === column.id).map((card) => card.title);
};
const columnId = (all: KanbanBoard, name: string) => all.columns.find((each) => each.name === name)!.id;
const addCard = (groupId: string, body: Record<string, unknown>) =>
  client.call<KanbanCardDetail>("POST", `/api/groups/${groupId}/kanban/cards`, body);

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
  billing = await client.call<GroupView>("POST", "/api/groups", { name: "billing" });
  website = await client.call<GroupView>("POST", "/api/groups", { name: "website" });
  // A workspace holds one agent that the person talks to, alice; bob only runs jobs.
  bob = await client.jobsAgent({ name: "bob", groupId: billing.id });
  alice = await client.createAgent({ name: "alice", groupId: billing.id });
  carol = await client.createAgent({ name: "carol", groupId: website.id });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("a workspace's board, from the dashboard", () => {
  it("starts with the columns To do, Doing and Done, and no cards", async () => {
    const fresh = await board(website.id);
    expect(fresh.columns.map((column) => column.name)).toEqual(["To do", "Doing", "Done"]);
    expect(fresh.cards).toEqual([]);
    // Reading it again does not add the columns a second time.
    expect((await board(website.id)).columns).toHaveLength(3);
  });

  it("adds a card at the bottom of the first column, with a stable id and the time of its last change", async () => {
    const before = Date.now();
    const card = await addCard(billing.id, { title: "  Fix   rounding in invoices  " });
    expect(card.id).toMatch(/^kcard_/);
    expect(card.title).toBe("Fix rounding in invoices");
    expect(card.updatedAt).toBeGreaterThanOrEqual(before);
    expect(card.updatedBy).toBeNull();
    const all = await board(billing.id);
    expect(card.columnId).toBe(columnId(all, "To do"));
    expect(all.columns.every((column) => column.id.startsWith("kcol_"))).toBe(true);
  });

  it("keeps a card's fields: description, who it is given to, due day and labels", async () => {
    const card = await addCard(billing.id, {
      title: "Write the release notes",
      description: "For **version 1.0**.",
      assignee: alice.id,
      dueDate: "2026-12-01",
      labels: ["Writing", "writing", " Launch "],
    });
    expect(card.assignee).toEqual({ kind: "agent", id: alice.id, name: "alice" });
    expect(card.dueDate).toBe("2026-12-01");
    // A label is kept once, whatever its capitals.
    expect(card.labels).toEqual(["Writing", "Launch"]);
    const changed = await client.call<KanbanCardDetail>("PATCH", `/api/groups/${billing.id}/kanban/cards/${card.id}`, {
      assignee: "owner",
      dueDate: null,
    });
    expect(changed.assignee).toEqual({ kind: "owner" });
    expect(changed.dueDate).toBeNull();
    expect(changed.description).toBe("For **version 1.0**.");
    expect(changed.revision).toBe(card.revision + 1);
  });

  it("refuses what a card cannot hold, in plain words", async () => {
    await expect(addCard(billing.id, { title: "   " })).rejects.toMatchObject({ status: 400 });
    await expect(addCard(billing.id, { title: "Bad day", dueDate: "2026-02-30" })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("is not a day"),
    });
    // A card can only be given to an agent of its own workspace.
    await expect(addCard(billing.id, { title: "Not ours", assignee: carol.id })).rejects.toMatchObject({ status: 400 });
    await expect(addCard(billing.id, { title: "Too many", labels: Array.from({ length: 11 }, (_, i) => `l${i}`) })).rejects.toMatchObject({ status: 400 });
  });

  it("refuses a change made on an old copy of a card", async () => {
    const card = await addCard(billing.id, { title: "Old copy" });
    await client.call("PATCH", `/api/groups/${billing.id}/kanban/cards/${card.id}`, { title: "Newer", revision: card.revision });
    await expect(
      client.call("PATCH", `/api/groups/${billing.id}/kanban/cards/${card.id}`, { title: "Stale", revision: card.revision }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("moves a card to another column and to another place in its own, keeping every place filled once", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "moves" });
    const first = await board(group.id);
    const todo = columnId(first, "To do");
    const doing = columnId(first, "Doing");
    const a = await addCard(group.id, { title: "A" });
    await addCard(group.id, { title: "B" });
    const c = await addCard(group.id, { title: "C" });
    // A card can be added at a place, here the top.
    await addCard(group.id, { title: "Top", index: 0 });
    expect(titles(await board(group.id), "To do")).toEqual(["Top", "A", "B", "C"]);
    // Within its own column: C to the second place.
    await client.call("POST", `/api/groups/${group.id}/kanban/cards/${c.id}/move`, { columnId: todo, index: 1 });
    expect(titles(await board(group.id), "To do")).toEqual(["Top", "C", "A", "B"]);
    // To another column, at the bottom when no place is given.
    await client.call("POST", `/api/groups/${group.id}/kanban/cards/${a.id}/move`, { columnId: doing });
    const after = await board(group.id);
    expect(titles(after, "To do")).toEqual(["Top", "C", "B"]);
    expect(titles(after, "Doing")).toEqual(["A"]);
    for (const column of after.columns) {
      const places = after.cards.filter((card) => card.columnId === column.id).map((card) => card.position);
      expect(places).toEqual(places.map((_, index) => index));
    }
    expect(after.columns.find((column) => column.id === todo)!.count).toBe(3);
  });

  it("adds, renames, reorders and deletes columns, and moves the cards of a deleted column to its left", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "columns" });
    let all = await client.call<KanbanBoard>("POST", `/api/groups/${group.id}/kanban/columns`, { name: "Review" });
    expect(all.columns.map((column) => column.name)).toEqual(["To do", "Doing", "Done", "Review"]);
    await expect(client.call("POST", `/api/groups/${group.id}/kanban/columns`, { name: "review" })).rejects.toMatchObject({ status: 409 });
    const review = columnId(all, "Review");
    all = await client.call<KanbanBoard>("PATCH", `/api/groups/${group.id}/kanban/columns/${review}`, { name: "In review", index: 2 });
    expect(all.columns.map((column) => column.name)).toEqual(["To do", "Doing", "In review", "Done"]);
    await addCard(group.id, { title: "Waiting for review", columnId: review });
    await addCard(group.id, { title: "Already doing", columnId: columnId(all, "Doing") });
    all = await client.call<KanbanBoard>("DELETE", `/api/groups/${group.id}/kanban/columns/${review}`);
    expect(all.columns.map((column) => column.name)).toEqual(["To do", "Doing", "Done"]);
    expect(titles(all, "Doing")).toEqual(["Already doing", "Waiting for review"]);
    // The last column cannot go.
    for (const column of all.columns.slice(1)) await client.call("DELETE", `/api/groups/${group.id}/kanban/columns/${column.id}`);
    const last = (await board(group.id)).columns[0]!;
    await expect(client.call("DELETE", `/api/groups/${group.id}/kanban/columns/${last.id}`)).rejects.toMatchObject({ status: 400 });
    expect((await board(group.id)).cards).toHaveLength(2);
  });

  it("keeps comments in the order they were written, and counts them on the card", async () => {
    const card = await addCard(billing.id, { title: "Discuss pricing" });
    await client.call("POST", `/api/groups/${billing.id}/kanban/cards/${card.id}/comments`, { body: "First thought." });
    const read = await client.call<KanbanCardDetail>("POST", `/api/groups/${billing.id}/kanban/cards/${card.id}/comments`, { body: "Second." });
    expect(read.comments.map((comment) => comment.body)).toEqual(["First thought.", "Second."]);
    expect(read.comments[0]!.author).toBeNull();
    expect((await board(billing.id)).cards.find((each) => each.id === card.id)!.commentCount).toBe(2);
    await expect(client.call("POST", `/api/groups/${billing.id}/kanban/cards/${card.id}/comments`, { body: "  " })).rejects.toMatchObject({ status: 400 });
    // The person's own comments may be long; only an agent's are kept to a few lines.
    const long = await client.call<KanbanCardDetail>("POST", `/api/groups/${billing.id}/kanban/cards/${card.id}/comments`, { body: "y".repeat(2000) });
    expect(long.comments.at(-1)!.body).toHaveLength(2000);
  });

  it("deletes a card", async () => {
    const card = await addCard(billing.id, { title: "Short-lived" });
    await client.call("DELETE", `/api/groups/${billing.id}/kanban/cards/${card.id}`);
    await expect(client.call("GET", `/api/groups/${billing.id}/kanban/cards/${card.id}`)).rejects.toMatchObject({ status: 404 });
  });

  it("does not show one workspace's card through another workspace", async () => {
    const card = await addCard(billing.id, { title: "Billing only" });
    await expect(client.call("GET", `/api/groups/${website.id}/kanban/cards/${card.id}`)).rejects.toMatchObject({ status: 404 });
    await expect(
      client.call("POST", `/api/groups/${website.id}/kanban/cards/${card.id}/move`, { columnId: columnId(await board(website.id), "Done") }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("tells an open dashboard when the board changes, with the first page of each column, as a read of the board answers", async () => {
    const socket = new WebSocket(client.daemon.url.replace("http", "ws") + "/api/stream", {
      headers: { authorization: `Bearer ${client.daemon.token}`, host: new URL(client.daemon.url).host },
    });
    await new Promise((resolve) => socket.once("open", resolve));
    const seen = new Promise<any>((resolve) => {
      socket.on("message", (data) => {
        const event = JSON.parse(String(data));
        if (event.type === "kanban" && event.groupId === billing.id) resolve(event);
      });
    });
    await addCard(billing.id, { title: "Seen live" });
    const event = await seen;
    // The first page of each column, not the whole board, which can hold thousands of cards: a dashboard that shows
    // those keeps them, and one that shows another page reads its pages again (scaling study, step 2).
    expect(event.board).toEqual(await board(billing.id));
    expect(event.board.cards.some((card: { title: string }) => card.title === "Seen live")).toBe(true);
    expect(event.board.pages.size).toBeGreaterThan(0);
    socket.close();
  });

  it("gives an agent's cards back to nobody when the agent is deleted, and deletes the board with its workspace", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "leaving" });
    const dave = await client.createAgent({ name: "dave", groupId: group.id });
    const card = await addCard(group.id, { title: "Dave's work", assignee: dave.id });
    await client.call("DELETE", `/api/agents/${dave.id}`);
    expect((await client.call<KanbanCardDetail>("GET", `/api/groups/${group.id}/kanban/cards/${card.id}`)).assignee).toBeNull();
    await client.call("DELETE", `/api/groups/${group.id}`);
    await expect(board(group.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("a workspace's board, a page of each column at a time", () => {
  let paged: GroupView;
  let todo: string;
  let doing: string;
  let question: KanbanCardDetail;
  const page = (query = "") => client.call<KanbanBoard>("GET", `/api/groups/${paged.id}/kanban${query}`);
  const topIn = (all: KanbanBoard, column: string) => all.cards.filter((card) => card.columnId === column && !card.parentId);

  beforeAll(async () => {
    paged = await client.call<GroupView>("POST", "/api/groups", { name: "paged" });
    const first = await page();
    todo = columnId(first, "To do");
    doing = columnId(first, "Doing");
    // The oldest card of To do is given to the person, so it waits on them from the last page.
    question = await addCard(paged.id, { title: "Old question for you", assignee: "owner" });
    for (let n = 1; n <= 45; n += 1) await addCard(paged.id, { title: `Card ${n}`, labels: n % 10 === 7 ? ["seven"] : [] });
    await addCard(paged.id, { title: "Doing one", columnId: doing });
  });

  it("shows the newest 20 cards of each column, in the column's own order, and counts every card", async () => {
    const all = await page();
    expect(all.pages?.size).toBe(20);
    expect(all.columns.find((column) => column.id === todo)!.count).toBe(46);
    expect(all.pages?.columns[todo]).toEqual({ offset: 0, matching: 46 });
    const shown = topIn(all, todo).map((card) => card.title);
    expect(shown).toEqual(Array.from({ length: 20 }, (_, at) => `Card ${26 + at}`));
    expect(topIn(all, doing).map((card) => card.title)).toEqual(["Doing one"]);
  });

  it("reads an older page of one column on its own, and the last page for a page past the end", async () => {
    const second = await page(`?offsets=${todo}:20`);
    expect(second.pages?.columns[todo]?.offset).toBe(20);
    expect(topIn(second, todo).map((card) => card.title)).toEqual(Array.from({ length: 20 }, (_, at) => `Card ${6 + at}`));
    expect(topIn(second, doing)).toHaveLength(1);
    const last = await page(`?offsets=${todo}:999`);
    expect(last.pages?.columns[todo]?.offset).toBe(40);
    expect(topIn(last, todo).map((card) => card.title)).toEqual(["Old question for you", "Card 1", "Card 2", "Card 3", "Card 4", "Card 5"]);
  });

  it("lists every card waiting on the person, whichever page it is on", async () => {
    const all = await page();
    expect(topIn(all, todo).some((card) => card.id === question.id)).toBe(false);
    expect(all.waiting?.map((card) => card.id)).toEqual([question.id]);
  });

  it("searches and narrows by holder on the disk, counting what matches", async () => {
    const found = await page("?search=seven");
    expect(found.pages?.columns[todo]?.matching).toBe(4);
    expect(topIn(found, todo).map((card) => card.title)).toEqual(["Card 7", "Card 17", "Card 27", "Card 37"]);
    expect(found.columns.find((column) => column.id === todo)!.count).toBe(46);
    // A word also finds the cards held by whoever it names, as the board's own search did.
    const yours = await page("?search=you");
    expect(topIn(yours, todo).map((card) => card.title)).toEqual(["Old question for you"]);
    const held = await page("?held=owner");
    expect(topIn(held, todo).map((card) => card.id)).toEqual([question.id]);
    expect(held.pages?.columns[doing]?.matching).toBe(0);
    // A search with the marks of the database's own patterns finds them as words.
    expect(topIn(await page(`?search=${encodeURIComponent("100%_")}`), todo)).toHaveLength(0);
  });

  it("moves a card just before or after a card shown, wherever the two are in the whole column", async () => {
    const card45 = topIn(await page(), todo).find((card) => card.title === "Card 45")!;
    const card10 = topIn(await page(`?offsets=${todo}:20`), todo).find((card) => card.title === "Card 10")!;
    const placeOf = async (id: string) => {
      const detail = await client.call<KanbanCardDetail>("GET", `/api/groups/${paged.id}/kanban/cards/${id}`);
      return detail.position;
    };
    // Card 45 is on the first page and Card 10 on the second; on the disk, Card 45 lands right before Card 10.
    await client.call("POST", `/api/groups/${paged.id}/kanban/cards/${card45.id}/move`, { columnId: todo, before: card10.id });
    expect(await placeOf(card45.id)).toBe(card10.position);
    expect(await placeOf(card10.id)).toBe(card10.position + 1);
    await client.call("POST", `/api/groups/${paged.id}/kanban/cards/${card45.id}/move`, { columnId: todo, after: card10.id });
    expect(await placeOf(card10.id)).toBe(card10.position);
    expect(await placeOf(card45.id)).toBe(card10.position + 1);
    // Being moved does not make a card newer: Card 45 stays on the first page.
    expect(topIn(await page(), todo).some((card) => card.id === card45.id)).toBe(true);
    const board2 = await page();
    // A card of another column cannot be the place beside it.
    const doingOne = topIn(board2, doing)[0]!;
    await expect(
      client.call("POST", `/api/groups/${paged.id}/kanban/cards/${card45.id}/move`, { columnId: todo, before: doingOne.id }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("a workspace's board, through an agent's tools", () => {
  it("offers the six board tools, each with a description", async () => {
    const mcp = await Mcp.of(alice);
    const { tools } = await mcp.rpc("tools/list");
    const board = tools.filter((tool: { name: string }) =>
      ["read_task_board", "read_board_card", "create_board_card", "change_board_card", "move_board_card", "comment_on_board_card"].includes(tool.name),
    );
    expect(board).toHaveLength(6);
    for (const tool of board) expect(tool.description.length).toBeGreaterThan(40);
  });

  it("lets an agent create a card, move it through the columns and comment on it", async () => {
    const mcp = await Mcp.of(alice);
    const made = await mcp.call("create_board_card", {
      title: "Chase overdue invoices",
      description: "Every invoice older than 30 days.",
      given_to: "me",
      due: "2026-12-15",
      labels: ["Billing"],
    });
    expect(made).toMatchObject({ column: "To do", title: "Chase overdue invoices", givenTo: "you", due: "2026-12-15", labels: ["Billing"] });
    // The owner sees the agent's name as who made it, and the card given to that agent.
    const seen = (await board(billing.id)).cards.find((card) => card.id === made.id)!;
    expect(seen.createdBy).toBe("alice");
    expect(seen.assignee).toEqual({ kind: "agent", id: alice.id, name: "alice" });

    const moved = await mcp.call("move_board_card", { card: "Chase overdue invoices", column: "doing" });
    expect(moved.column).toBe("Doing");
    const done = await mcp.call("move_board_card", { card: made.id, column: "Done", position: 1 });
    expect(done).toMatchObject({ column: "Done", position: 1 });
    expect((await board(billing.id)).cards.find((card) => card.id === made.id)!.updatedBy).toBe("alice");

    const commented = await mcp.call("comment_on_board_card", { card: made.id, text: "Sent reminders to 4 customers." });
    expect(commented.comments).toEqual([expect.objectContaining({ by: "you", text: "Sent reminders to 4 customers." })]);
    // An agent's comment is a few lines; the detail goes in a document or a pull request.
    const tooLong = await mcp.call("comment_on_board_card", { card: made.id, text: "x".repeat(601) });
    expect(tooLong.error).toContain("This comment is 601 characters long, and an agent's comment can be at most 600.");
    expect(tooLong.error).toContain("put the detail in a page of the workspace or a pull request");
    // Another agent reads the comment as alice's.
    const read = await (await Mcp.of(bob)).call("read_board_card", { card: made.id });
    expect(read.comments[0].by).toBe("alice");
    expect(read.givenTo).toBe("alice");
  });

  it("reads the board as columns with their cards, and gives cards to the person or the agent itself, never to another agent", async () => {
    const mcp = await Mcp.of(bob);
    await mcp.call("create_board_card", { title: "Ask about the refund policy", given_to: "the person", column: "To do" });
    // Only the person gives cards to other agents (owner, 26 November 2026), so nothing is made.
    const refused = await mcp.call("create_board_card", { title: "Review alice's draft", given_to: "alice" });
    expect(refused.error).toContain("Only the person gives cards to other agents");
    await mcp.call("create_board_card", { title: "Review alice's draft", given_to: "me" });
    const read = await mcp.call("read_task_board");
    expect(read.columns.map((column: { name: string }) => column.name)).toEqual(["To do", "Doing", "Done"]);
    const todo = read.columns[0].cards;
    expect(todo.find((card: { title: string }) => card.title === "Ask about the refund policy").givenTo).toBe("the person");
    expect(todo.filter((card: { title: string }) => card.title === "Review alice's draft").map((card: { givenTo: string }) => card.givenTo)).toEqual(["you"]);
    expect((await mcp.call("change_board_card", { card: "Review alice's draft", given_to: "alice" })).error).toContain("Only the person gives cards to other agents");
    const changed = await mcp.call("change_board_card", { card: "Review alice's draft", given_to: "nobody", labels: ["Review"] });
    expect(changed).toMatchObject({ givenTo: null, labels: ["Review"] });
  });

  it("answers a wrong column, card or agent with what does exist", async () => {
    const mcp = await Mcp.of(alice);
    const column = await mcp.call("move_board_card", { card: "Chase overdue invoices", column: "Someday" });
    expect(column.error).toContain('"To do", "Doing", "Done"');
    expect((await mcp.call("read_board_card", { card: "No such card" })).error).toContain("read_task_board");
    const agent = await mcp.call("create_board_card", { title: "For a stranger", given_to: "carol" });
    expect(agent.error).toContain('"alice"');
  });

  it("keeps each workspace's board to itself", async () => {
    const theirs = await (await Mcp.of(alice)).call("create_board_card", { title: "Billing secret" });
    const mcp = await Mcp.of(carol);
    expect((await mcp.call("read_board_card", { card: theirs.id })).error).toBeDefined();
    const read = await mcp.call("read_task_board");
    expect(JSON.stringify(read)).not.toContain("Billing secret");
  });

  it("lets an agent make a new column, at the right end or at the place it names", async () => {
    const mcp = await Mcp.of(alice);
    const made = await mcp.call("create_board_column", { name: "Review" });
    expect(made.columns.map((column: { name: string }) => column.name)).toEqual(["To do", "Doing", "Done", "Review"]);
    const placed = await mcp.call("create_board_column", { name: "Waiting on the client", position: 2 });
    expect(placed.columns.map((column: { name: string }) => column.name)).toEqual(["To do", "Waiting on the client", "Doing", "Done", "Review"]);
    expect(placed.columns[1]).toMatchObject({ name: "Waiting on the client", position: 2 });
    // A card can go into the new column at once.
    expect((await mcp.call("create_board_card", { title: "Check the draft", column: "Review" })).column).toBe("Review");
    expect((await mcp.call("create_board_column", { name: "review" })).error).toContain('already has a column called "review"');
    expect((await mcp.call("create_board_column", { name: "Later", position: 0 })).error).toContain('"position"');
    expect((await mcp.call("read_task_board")).columns.map((column: { name: string }) => column.name)).toEqual(["To do", "Waiting on the client", "Doing", "Done", "Review"]);
  });
});
