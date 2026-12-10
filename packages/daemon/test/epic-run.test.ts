import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type KanbanBoard, type KanbanCardDetail } from "../src/index.js";
import { areasOverlap, epicBranch } from "../src/kanban.js";
import { Client, tempHome } from "./helpers.js";

/*
 * The run of an epic (owner, 9 December 2026): the person starts it with the one agent that does all its work.
 * Catervas gives that agent each ready task, at most two at the same time, and never two that share an area. An agent
 * finishes a task with a hand-over note, which the tasks after it read first.
 */

let client: Client;
let shop: GroupView;
let agent: AgentView;

const board = (groupId: string) => client.call<KanbanBoard>("GET", `/api/groups/${groupId}/kanban`);
const readCard = (groupId: string, id: string) => client.call<KanbanCardDetail>("GET", `/api/groups/${groupId}/kanban/cards/${id}`);
const start = (id: string, agentId: string) => client.call<KanbanCardDetail>("POST", `/api/groups/${shop.id}/kanban/cards/${id}/epic/start`, { agentId });
const pause = (id: string) => client.call<KanbanCardDetail>("POST", `/api/groups/${shop.id}/kanban/cards/${id}/epic/pause`, {});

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

/** The tasks of an epic given to the agent and not done: the ones that run. */
async function running(keys: Record<string, string>): Promise<string[]> {
  const all = await board(shop.id);
  const done = all.columns.find((column) => column.name === "Done")!.id;
  const ids = new Set(Object.values(keys));
  return all.cards.filter((card) => ids.has(card.id) && card.assignee?.kind === "agent" && card.columnId !== done).map((card) => Object.entries(keys).find(([, id]) => id === card.id)![0]).sort();
}

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
  shop = await client.call<GroupView>("POST", "/api/groups", { name: "shop" });
  agent = await client.createAgent({ name: "builder", groupId: shop.id });
  await tool("create_page", { name: "Shop app: spec", markdown: "# Goal\n\nA shop app." });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("the run of an epic", () => {
  it("gives the ready tasks to the chosen agent, two at most, and the next one when a task is finished", async () => {
    const made = await tool("create_epic", {
      title: "Shop app",
      spec_page: "Shop app: spec",
      cards: [
        { key: "a", title: "Task A", done_when: ["a works"], areas: ["src/a"] },
        { key: "b", title: "Task B", done_when: ["b works"], areas: ["src/b"] },
        { key: "c", title: "Task C", done_when: ["c works"], areas: ["src/c"] },
        { key: "d", title: "Task D", done_when: ["d works"], waits_for: ["a"] },
      ],
    });
    expect(await running(made.keys)).toEqual([]);
    const started = await start(made.id, agent.id);
    expect(started.epic).toMatchObject({ state: "running", agentId: agent.id });
    expect(await running(made.keys)).toEqual(["a", "b"]);
    // An agent finishes a task of an epic only with a hand-over note.
    expect((await tool("move_board_card", { card: made.keys.a, column: "Done" })).error).toContain("finish_task");
    const finished = await tool("finish_task", { card: made.keys.a, note: "Built src/a. Call a() to use it." });
    expect(finished).toMatchObject({ column: "Done", handoverNote: "Built src/a. Call a() to use it." });
    // Task A is done, so its place goes to the next ready task, C; D waits for A and is ready too, but there is room for one.
    expect(await running(made.keys)).toEqual(["b", "c"]);
    // The task that waited for A reads A's hand-over note, the spec page and the epic's branch first.
    await tool("finish_task", { card: made.keys.b, note: "Built src/b." });
    expect(await running(made.keys)).toEqual(["c", "d"]);
    const words = client.daemon.manager.kanban.epicTaskWords(shop.id, await readCard(shop.id, made.keys.d)).join("\n");
    expect(words).toContain(`the page "Shop app: spec"`);
    expect(words).toContain(epicBranch("Shop app", made.id));
    expect(words).toContain("Work in a git worktree of your own");
    expect(words).toContain(`Hand-over note of "Task A"`);
    expect(words).toContain("Built src/a. Call a() to use it.");
    expect(words).not.toContain("Built src/b.");
    // A task that cannot finish is given back, so that it does not keep a place the epic needs.
    expect(words).toContain("give the card to the person with change_board_card");
  });

  it("never runs two tasks that share an area at the same time", async () => {
    const made = await tool("create_epic", {
      title: "Shared folders",
      spec_page: "Shop app: spec",
      cards: [
        { key: "x", title: "Storage", done_when: ["x"], areas: ["src/storage/"] },
        { key: "y", title: "Storage tests", done_when: ["y"], areas: ["src/storage/tests"] },
        { key: "z", title: "Emails", done_when: ["z"], areas: ["src/email"] },
      ],
    });
    await start(made.id, agent.id);
    expect(await running(made.keys)).toEqual(["x", "z"]);
    await tool("finish_task", { card: made.keys.x, note: "Storage is in src/storage." });
    expect(await running(made.keys)).toEqual(["y", "z"]);
  });

  it("starts no new task while paused, and goes on when started again", async () => {
    const made = await tool("create_epic", {
      title: "Paused epic",
      spec_page: "Shop app: spec",
      cards: [
        { key: "a", title: "First", done_when: ["x"] },
        { key: "b", title: "Second", done_when: ["x"] },
        { key: "c", title: "Third", done_when: ["x"] },
      ],
    });
    await start(made.id, agent.id);
    expect((await pause(made.id)).epic?.state).toBe("paused");
    await tool("finish_task", { card: made.keys.a, note: "Done." });
    expect(await running(made.keys)).toEqual(["b"]);
    expect((await readCard(shop.id, made.id)).history.map((line) => line.what)).toEqual(expect.arrayContaining(["paused the epic", "started the epic, with builder doing its work"]));
    await start(made.id, agent.id);
    expect(await running(made.keys)).toEqual(["b", "c"]);
  });

  it("lets a person move a task to Done without a note, and refuses what cannot start or pause", async () => {
    const made = await tool("create_epic", { title: "Rules of the run", spec_page: "Shop app: spec", cards: [{ key: "a", title: "Only", done_when: ["x"] }] });
    await expect(pause(made.id)).rejects.toMatchObject({ status: 400, message: expect.stringContaining("not running") });
    await expect(start(made.id, "ag_nobody")).rejects.toMatchObject({ status: 404 });
    const done = (await board(shop.id)).columns.find((column) => column.name === "Done")!.id;
    await client.call("POST", `/api/groups/${shop.id}/kanban/cards/${made.keys.a}/move`, { columnId: done });
    await client.call("POST", `/api/groups/${shop.id}/kanban/cards/${made.keys["check-the-whole-product"]}/move`, { columnId: done });
    expect((await readCard(shop.id, made.id)).epic?.state).toBe("done");
    await expect(start(made.id, agent.id)).rejects.toMatchObject({ status: 400, message: expect.stringContaining("finished") });
    // A task outside a running epic needs no note: a person or an agent moves it as before.
    const plain = await tool("create_board_card", { title: "A plain card" });
    expect((await tool("move_board_card", { card: plain.id, column: "Done" })).column).toBe("Done");
  });
});

describe("jobs that wake on a column", () => {
  it("hear of an epic card of the board, but not of its parts and tasks", async () => {
    const heard: { cardId: string; parentId: string | null }[] = [];
    const listen = (landing: { cardId: string; parentId: string | null }) => heard.push(landing);
    client.daemon.manager.kanban.on("landed", listen);
    try {
      const made = await tool("create_epic", { title: "Quiet epic", spec_page: "Shop app: spec", cards: [{ key: "a", title: "Only", done_when: ["x"] }] });
      await start(made.id, agent.id);
      await tool("finish_task", { card: made.keys.a, note: "Done." });
      await tool("finish_task", { card: made.keys["check-the-whole-product"], note: "All passed." });
      expect(heard.map((each) => each.cardId)).toEqual([made.id, made.id]);
    } finally {
      client.daemon.manager.kanban.off("landed", listen);
    }
  });
});

describe("areas and branch names", () => {
  it("counts a folder and what it holds as one area, and names the branch from the title", () => {
    expect(areasOverlap("src/storage/", "src/storage/tests")).toBe(true);
    expect(areasOverlap("./src/a", "src/a")).toBe(true);
    expect(areasOverlap("src/a", "src/ab")).toBe(false);
    expect(epicBranch("Booking website for the shop!", "kcard_1234abcdef")).toBe("epic-booking-website-for-the-shop-abcdef");
  });
});
