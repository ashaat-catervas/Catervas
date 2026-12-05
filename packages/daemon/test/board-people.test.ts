import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type Daemon, type GroupView, type KanbanCardDetail } from "../src/index.js";
import { StandInPeople } from "../src/sockets.js";
import { Client, tempHome } from "./helpers.js";

/**
 * Named people on the board and in the workspace tools: rule 4 of "People in a workspace" in the cloud hosting plan.
 * A card can be given to any member, the agents' tools take and give people's names, a change to a card keeps
 * who made it, and a removed person's cards go back to nobody with a comment naming who held them. "The
 * person" still works and means the workspace's Owners.
 */

let home: string;
let daemon: Daemon;
let owner: Client;
let omar: Client;
let shared: GroupView;
let builder: AgentView;

beforeAll(async () => {
  home = tempHome();
  daemon = await startDaemon({
    home,
    port: 0,
    keyStore: null,
    notices: { limits: { tickMs: 300 } },
    sockets: {
      identity: new StandInPeople({
        omar: { email: "omar@example.com", name: "Omar" },
        lina: { email: "lina@example.com", name: "Lina" },
      }),
    },
  });
  owner = new Client(daemon);
  omar = owner.as("omar");
  shared = await owner.call<GroupView>("POST", "/api/groups", { name: "Launch team" });
  for (const email of ["omar@example.com", "lina@example.com"]) await owner.call("POST", `/api/groups/${shared.id}/invitations`, { email });
  await omar.call("GET", "/api/me");
  await owner.as("lina").call("GET", "/api/me");
  builder = await owner.createAgent({ name: "Builder", groupId: shared.id, approvals: "auto-all" });
  await owner.waitForAgent(builder.id, (view) => view.state === "running");
}, 30_000);

afterAll(async () => {
  await owner.destroyAll();
  await daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

/** A connector of the agent, the way its harness would reach it. */
async function toolsOf(agent: AgentView, connector: string) {
  const session = await owner.newSession(agent.id);
  const servers: { name: string; url: string; headers: { name: string; value: string }[] }[] = JSON.parse(await owner.ask(agent.id, session.id, "connectors"));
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
    return JSON.parse(text);
  };
}

const cards = (groupId: string) => `/api/groups/${groupId}/kanban/cards`;

describe("a card given to a named person", () => {
  it("is shown with their name, and keeps who made it, changed it and wrote on it", async () => {
    const made = await omar.call<KanbanCardDetail>("POST", cards(shared.id), { title: "Write the launch post", assignee: "person:lina" });
    expect(made.assignee).toEqual({ kind: "person", id: "lina", name: "Lina" });
    expect(made.createdByPerson).toEqual({ id: "omar", name: "Omar" });
    const changed = await owner.call<KanbanCardDetail>("PATCH", `${cards(shared.id)}/${made.id}`, { dueDate: "2026-12-01" });
    expect(changed.updatedByPerson).toEqual({ id: "owner", name: "Owner" });
    const commented = await omar.call<KanbanCardDetail>("POST", `${cards(shared.id)}/${made.id}/comments`, { body: "Draft is in the plan page." });
    expect(commented.comments.at(-1)).toMatchObject({ author: null, person: { id: "omar", name: "Omar" }, body: "Draft is in the plan page." });
    // Someone who is not in the workspace cannot be given a card.
    await expect(owner.call("POST", cards(shared.id), { title: "Nope", assignee: "person:mallory" })).rejects.toMatchObject({ status: 400 });
    // The "Given to" list comes from the workspace's members, which every dashboard has. A board read a page at a
    // time leaves its people out, because at 1,000 people the list made every read long (scaling study, step 2).
    const members = await omar.call<{ members: { name: string; role: string }[] }>("GET", `/api/groups/${shared.id}/members`);
    expect(members.members.map((each) => [each.name, each.role])).toEqual([
      ["Owner", "owner"],
      ["Omar", "member"],
      ["Lina", "member"],
    ]);
    const board = await omar.call<{ people?: unknown }>("GET", `/api/groups/${shared.id}/kanban`);
    expect(board.people).toBeUndefined();
  });

  it("is told to an agent by the name of the person who gave it", async () => {
    const before = (await owner.events(builder.id)).length;
    await omar.call<KanbanCardDetail>("POST", cards(shared.id), { title: "Check the links", assignee: builder.id });
    const events = await owner.waitForEvents(builder.id, (all) =>
      all.slice(before).some((each) => each.event.type === "message.delta" && each.event.role === "user" && each.event.text.includes("Check the links")),
    );
    const notice = events.slice(before).find((each) => each.event.type === "message.delta" && each.event.role === "user" && each.event.text.includes("Check the links"));
    expect((notice!.event as { text: string }).text).toContain("Omar gave you a card on the workspace's board");
    // A card opens a conversation of its own, whose first message says who the people are.
    expect((notice!.event as { text: string }).text).toContain('(The people of the workspace: Owner (Owner), Omar (Member), Lina (Member). "The person" means its Owners.)');
  });
});

describe("the agents' tools", () => {
  it("take and give people's names, and still take \"the person\" for the Owners", async () => {
    const tool = await toolsOf(builder, WORKSPACE_CONNECTOR);
    const forLina = await tool("create_board_card", { title: "Review the copy", given_to: "Lina" });
    expect(forLina.givenTo).toBe("Lina");
    const forOwners = await tool("create_board_card", { title: "Approve the budget", given_to: "the person" });
    expect(forOwners.givenTo).toBe("the person");
    const unknown = await tool("create_board_card", { title: "Who?", given_to: "Mallory" });
    expect(unknown.error).toContain('one of its people: "Owner", "Omar", "Lina"');
    const board = await tool("read_task_board", {});
    expect(board.people).toEqual(["Owner (Owner)", "Omar (Member)", "Lina (Member)"]);
  });
});

describe("a person removed from the workspace", () => {
  it("leaves their cards given to nobody, each with a comment naming who held it", async () => {
    const theirs = (await owner.call<{ cards: { id: string; title: string; assignee: { kind: string; id?: string } | null }[] }>("GET", `/api/groups/${shared.id}/kanban`)).cards.filter(
      (card) => card.assignee?.kind === "person" && card.assignee.id === "lina",
    );
    expect(theirs.map((card) => card.title).sort()).toEqual(["Review the copy", "Write the launch post"]);
    await owner.call("DELETE", `/api/groups/${shared.id}/members/lina`);
    for (const card of theirs) {
      const after = await owner.call<KanbanCardDetail>("GET", `${cards(shared.id)}/${card.id}`);
      expect(after.assignee).toBeNull();
      expect(after.comments.at(-1)).toMatchObject({
        person: { id: "owner", name: "Owner" },
        body: "Lina held this card and has left the workspace, so it is now given to nobody.",
      });
    }
    // What she wrote still carries her name.
    const first = await owner.call<KanbanCardDetail>("GET", `${cards(shared.id)}/${theirs.find((card) => card.title === "Write the launch post")!.id}`);
    expect(first.createdByPerson).toEqual({ id: "omar", name: "Omar" });
  });
});
