import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { Workflow, checkWorkflow, type AgentExport, type BoardDoc } from "@catervas/core";
import type { AgentView, BoardView, GroupView } from "../src/index.js";
import { Store } from "../src/store.js";
import { Client, boot, sleep, tempHome } from "./helpers.js";

let home: string;
let client: Client;

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

const sample: BoardDoc = {
  items: [
    { id: "n1", kind: "note", x: 0, y: 0, width: 200, height: 120, text: "Ideas for Q1", tone: "plain" },
    { id: "s1", kind: "shape", shape: "diamond", x: 300, y: 0, width: 140, height: 100, text: "Ship?", tone: "dark" },
  ],
  arrows: [{ id: "a1", from: "n1", to: "s1", fromSide: "right", toSide: "left", label: "then" }],
  workflows: [],
};

/** A workspace as Catervas lists it now. */
const groupNow = (id: string) => client.call<GroupView[]>("GET", "/api/groups").then((all) => all.find((each) => each.id === id)!);
/**
 * Make a workspace with one whiteboard, called "Whiteboard". A new workspace
 * has none of its own, so the tests that draw on one make it first.
 */
const workspace = async (name: string, call: typeof client.call = client.call.bind(client)) => {
  const group = await call<GroupView>("POST", "/api/groups", { name });
  await call<BoardView>("POST", `/api/groups/${group.id}/boards`, {});
  return (await call<GroupView[]>("GET", "/api/groups")).find((each) => each.id === group.id)!;
};
/** The id of a workspace's first whiteboard. */
const boardOf = (group: GroupView) => group.boards[0]!.id;
const load = (kind: string, id: string) => client.call<BoardView>("GET", `/api/boards/${kind}/${id}`);
/** Save on the version that is there now, as a tab that is up to date does. */
const save = async (kind: string, id: string, doc: unknown) => {
  const version = await load(kind, id).then((board) => board.version, () => 0);
  return client.call<BoardView>("PUT", `/api/boards/${kind}/${id}`, { doc, version });
};

async function refusal(promise: Promise<unknown>): Promise<{ status: number; message: string }> {
  try {
    await promise;
  } catch (error) {
    return { status: (error as { status: number }).status, message: (error as Error).message };
  }
  throw new Error("The request was expected to be refused.");
}

describe("whiteboards", () => {
  it("starts empty, keeps what is saved, and counts each save", async () => {
    const group = await workspace("Billing");
    const empty = await load("board", boardOf(group));
    expect(empty).toMatchObject({ name: "Billing", title: "Whiteboard", groupId: group.id, version: 0, doc: { items: [], arrows: [], workflows: [] } });

    const first = await save("board", boardOf(group), sample);
    expect(first.version).toBe(1);
    expect(first.doc).toEqual(sample);
    const second = await save("board", boardOf(group), { ...sample, arrows: [] });
    expect(second.version).toBe(2);
    expect((await load("board", boardOf(group))).doc.arrows).toEqual([]);
  });

  it("gives an agent in no workspace a board of its own", async () => {
    const agent = await client.createAgent({ name: "loner", start: false });
    await save("agent", agent.id, sample);
    expect((await load("agent", agent.id)).doc).toEqual(sample);
  });

  it("sends an agent in a workspace to its workspace's board", async () => {
    const group = await workspace("Website");
    const agent = await client.createAgent({ name: "site-bot", start: false, groupId: group.id });
    const { status, message } = await refusal(load("agent", agent.id));
    expect(status).toBe(409);
    expect(message).toContain("Website");
    expect((await refusal(save("agent", agent.id, sample))).status).toBe(409);
  });

  it("lets a workspace have several whiteboards, each with its own name and drawing", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "Research" });
    // A new workspace has no whiteboard until one is made.
    expect(group.boards).toEqual([]);
    const first = await client.call<BoardView>("POST", `/api/groups/${group.id}/boards`, {});
    expect(first).toMatchObject({ title: "Whiteboard", name: "Research", groupId: group.id, version: 0 });
    const second = await client.call<BoardView>("POST", `/api/groups/${group.id}/boards`, {});
    expect(second).toMatchObject({ title: "Whiteboard 2", name: "Research", groupId: group.id, version: 0 });
    const named = await client.call<BoardView>("POST", `/api/groups/${group.id}/boards`, { name: "Release plan" });
    expect(named.title).toBe("Release plan");
    expect((await groupNow(group.id)).boards.map((board) => board.name)).toEqual([
      "Whiteboard",
      "Whiteboard 2",
      "Release plan",
    ]);

    await save("board", named.scope.id, { ...sample, workflows: [workflow()] });
    expect((await load("board", first.scope.id)).doc.items).toEqual([]);
    expect((await groupNow(group.id)).boards[2]).toMatchObject({ workflows: 1 });

    const renamed = await client.call<BoardView>("PATCH", `/api/boards/board/${named.scope.id}`, { name: "Releases" });
    expect(renamed.title).toBe("Releases");
    expect((await refusal(client.call("PATCH", `/api/boards/board/${named.scope.id}`, { name: "  " }))).status).toBe(400);
  });

  it("deletes a whiteboard for good, even the workspace's only one", async () => {
    const group = await workspace("No boards");
    const id = boardOf(group);
    await save("board", id, { ...sample, workflows: [workflow()] });
    await client.call("DELETE", `/api/boards/board/${id}`);
    expect((await groupNow(group.id)).boards).toEqual([]);
    expect((await refusal(load("board", id))).status).toBe(404);
    // A save sent late by another tab does not bring it back.
    expect((await refusal(client.call("PUT", `/api/boards/board/${id}`, { doc: sample, version: 1 }))).status).toBe(404);
    expect((await refusal(client.call("PUT", `/api/boards/board/${id}`, { doc: sample, version: 0 }))).status).toBe(404);
    expect((await groupNow(group.id)).boards).toEqual([]);
    expect((await refusal(client.call("DELETE", `/api/boards/board/${id}`))).status).toBe(404);
    // An agent in the workspace still has no board of its own.
    const agent = await client.createAgent({ name: "boardless", start: false, groupId: group.id });
    expect((await refusal(load("agent", agent.id))).status).toBe(409);
  });

  it("keeps a deleted whiteboard deleted when Catervas starts again", async () => {
    const restartHome = tempHome();
    let daemon = await boot(restartHome);
    try {
      const group = await workspace("Restarted", daemon.call.bind(daemon));
      const kept = await daemon.call<BoardView>("POST", `/api/groups/${group.id}/boards`, { name: "Kept" });
      await daemon.call("DELETE", `/api/boards/board/${boardOf(group)}`);
      await daemon.daemon.close();
      daemon = await boot(restartHome);
      const after = await daemon.call<GroupView[]>("GET", "/api/groups").then((all) => all.find((each) => each.id === group.id)!);
      expect(after.boards.map((board) => board.id)).toEqual([kept.scope.id]);
    } finally {
      await daemon.daemon.close();
      fs.rmSync(restartHome, { recursive: true, force: true });
    }
  });

  it("tells every open dashboard when a whiteboard is made, renamed or deleted", async () => {
    const group = await workspace("Watched boards");
    const received: { type: string; groups?: GroupView[] }[] = [];
    const socket = new WebSocket(`ws://127.0.0.1:${client.daemon.port}/api/stream`, {
      headers: { authorization: `Bearer ${client.daemon.token}` },
    });
    socket.on("message", (data) => received.push(JSON.parse(data.toString())));
    await new Promise((resolve) => socket.once("open", resolve));
    const made = await client.call<BoardView>("POST", `/api/groups/${group.id}/boards`, { name: "Extra" });
    await client.call("DELETE", `/api/boards/board/${made.scope.id}`);
    await sleep(200);
    socket.close();
    const lists = received
      .filter((message) => message.type === "groups")
      .map((message) => message.groups!.find((each) => each.id === group.id)!.boards.map((board) => board.name));
    expect(lists).toContainEqual(["Whiteboard", "Extra"]);
    expect(lists.at(-1)).toEqual(["Whiteboard"]);
  });

  it("refuses a board that cannot be read, and one for something that does not exist", async () => {
    const agent = await client.createAgent({ name: "careful", start: false });
    // An arrow to nothing.
    const broken = { items: sample.items, arrows: [{ id: "a1", from: "n1", to: "gone" }] };
    expect((await refusal(save("agent", agent.id, broken))).status).toBe(400);
    // Two things with the same id.
    const twice = { items: [sample.items[0], sample.items[0]], arrows: [] };
    expect((await refusal(save("agent", agent.id, twice))).status).toBe(400);
    // A size past the limit.
    const huge = { items: [{ ...sample.items[0], width: 10_000 }], arrows: [] };
    expect((await refusal(save("agent", agent.id, huge))).status).toBe(400);
    expect((await refusal(load("agent", "agt_missing"))).status).toBe(404);
    expect((await refusal(load("board", "brd_missing"))).status).toBe(404);
    expect((await refusal(load("planet", agent.id))).status).toBe(400);
    expect((await load("agent", agent.id)).version).toBe(0);
  });

  it("tells every open dashboard when a board is saved", async () => {
    const agent = await client.createAgent({ name: "watched", start: false });
    const received: { type: string; board?: BoardView }[] = [];
    const socket = new WebSocket(`ws://127.0.0.1:${client.daemon.port}/api/stream`, {
      headers: { authorization: `Bearer ${client.daemon.token}` },
    });
    socket.on("message", (data) => received.push(JSON.parse(data.toString())));
    await new Promise((resolve) => socket.once("open", resolve));
    await save("agent", agent.id, sample);
    await sleep(100);
    socket.close();
    const boards = received.filter((message) => message.type === "board");
    expect(boards).toHaveLength(1);
    expect(boards[0]!.board).toMatchObject({ scope: { kind: "agent", id: agent.id }, version: 1, doc: sample });
  });

  it("goes with the agent or the workspace it belongs to", async () => {
    const agent = await client.createAgent({ name: "short-lived", start: false });
    await save("agent", agent.id, sample);
    await client.call("DELETE", `/api/agents/${agent.id}`);
    expect((await refusal(load("agent", agent.id))).status).toBe(404);

    const group = await workspace("Gone soon");
    await save("board", boardOf(group), sample);
    await client.call("DELETE", `/api/groups/${group.id}`);
    // A new workspace never inherits an old one's board.
    const again = await workspace("Gone soon");
    expect((await load("board", boardOf(again))).version).toBe(0);
  });

  it("is copied with a duplicate, saved in an agent's file, and made again from it", async () => {
    const agent = await client.createAgent({ name: "planner", start: false });
    await save("agent", agent.id, sample);

    const copy = await client.call<AgentView>("POST", `/api/agents/${agent.id}/duplicate`);
    expect((await load("agent", copy.id)).doc).toEqual(sample);
    // From then on the two boards are separate.
    await save("agent", copy.id, { items: [], arrows: [], workflows: [] });
    expect((await load("agent", agent.id)).doc).toEqual(sample);

    const file = await client.call<AgentExport>("GET", `/api/agents/${agent.id}/export`);
    expect(file.board).toEqual(sample);
    const made = await client.call<AgentView>("POST", "/api/agents/import", file);
    expect((await load("agent", made.id)).doc).toEqual(sample);
  });

  it("leaves a workspace's board out of a member's file and its duplicate", async () => {
    const group = await workspace("Shared");
    await save("board", boardOf(group), sample);
    // A duplicate goes in the same workspace, which holds one agent that the person talks to, so the member only runs jobs.
    const member = await client.createAgent({ name: "member", start: false, groupId: group.id, jobsOnly: true });
    const file = await client.call<AgentExport>("GET", `/api/agents/${member.id}/export`);
    expect(file.board).toBeUndefined();
    const copy = await client.call<AgentView>("POST", `/api/agents/${member.id}/duplicate`);
    expect(copy.group?.id).toBe(group.id);
    expect(copy.jobsOnly).toBe(true);
    expect((await refusal(load("agent", copy.id))).status).toBe(409);
  });

  it("reads an agent's file saved before whiteboards existed", async () => {
    const agent = await client.createAgent({ name: "older", start: false });
    const file = await client.call<AgentExport>("GET", `/api/agents/${agent.id}/export`);
    delete (file as Partial<AgentExport>).board;
    const made = await client.call<AgentView>("POST", "/api/agents/import", file);
    expect((await load("agent", made.id)).version).toBe(0);
  });
});

/** A small workflow that is ready to run: Wake up, one Task, End. */
function workflow(id = "w1", runnerId: string | null = null): Workflow {
  const step = (sid: string, kind: string, y: number, extra: object = {}) => ({
    id: `${id}-${sid}`, kind, x: 20, y, width: 160, height: 60, title: "", instructions: "", allowChanges: false, agentId: null, ...extra,
  });
  return Workflow.parse({
    id,
    name: "Morning check",
    x: 600,
    y: 0,
    width: 400,
    height: 400,
    runnerId,
    steps: [
      step("wake", "wake", 20, { schedule: { days: [1, 2, 3, 4, 5], time: "07:00" } }),
      step("task", "task", 120, { instructions: "Read the open tickets." }),
      step("end", "end", 220),
    ],
    links: [
      { id: `${id}-l1`, from: `${id}-wake`, to: `${id}-task`, exit: "next" },
      { id: `${id}-l2`, from: `${id}-task`, to: `${id}-end`, exit: "next" },
    ],
  });
}

describe("jobs drawn on a whiteboard", () => {
  it("are saved with the board and come back the same", async () => {
    const agent = await client.createAgent({ name: "flows", start: false });
    const doc = { ...sample, workflows: [workflow("wa1"), workflow("wa2")] };
    const saved = await save("agent", agent.id, doc);
    expect(saved.doc.workflows).toEqual(doc.workflows);
    expect(saved.timeZone).toBeTruthy();
    // Each is a job of the agent's own, made switched off.
    expect(await client.call("GET", `/api/jobs/wa1`)).toMatchObject({ agentId: agent.id, on: false, drawing: { scope: { kind: "agent", id: agent.id } } });
    // Taking one off the board takes away only its drawing: the job stays, drawn nowhere.
    await save("agent", agent.id, { ...sample, workflows: [workflow("wa2")] });
    expect((await load("agent", agent.id)).doc.workflows.map((each) => each.id)).toEqual(["wa2"]);
    expect(await client.call("GET", `/api/jobs/wa1`)).toMatchObject({ name: "Morning check", drawing: null });
    expect((await client.call<{ id: string }[]>("GET", `/api/agents/${agent.id}/jobs`)).map((each) => each.id)).toEqual(["wa1", "wa2"]);
  });

  it("keeps notes and arrows apart from workflow steps", async () => {
    const agent = await client.createAgent({ name: "apart", start: false });
    const crossing = { ...sample, arrows: [{ id: "x", from: "n1", to: "w1-task", label: "" }], workflows: [workflow()] };
    expect((await refusal(save("agent", agent.id, crossing))).status).toBe(400);
  });

  it("travel with a duplicate and an agent's file, as jobs of their own with ids of their own, drawn or not", async () => {
    const agent = await client.createAgent({ name: "flow-source", start: false });
    await save("agent", agent.id, { ...sample, workflows: [workflow("wt1"), workflow("wt2")] });
    // One of them drawn on no whiteboard, at medium effort.
    await client.call("DELETE", `/api/jobs/wt2/drawing`);
    await client.call("PUT", `/api/jobs/wt2`, { name: "Undrawn", schedule: { days: "weekdays", time: "07:00" }, steps: [{ key: "t", kind: "task", instructions: "Read." }], effort: "medium" });
    const sameJob = (each: Workflow) => ({ ...each, id: "" });
    const copy = await client.call<AgentView>("POST", `/api/agents/${agent.id}/duplicate`);
    const copied = (await load("agent", copy.id)).doc.workflows;
    expect(copied.map(sameJob)).toEqual([sameJob(workflow("wt1"))]);
    expect(copied[0]!.id).not.toBe("wt1");
    const file = await client.call<AgentExport>("GET", `/api/agents/${agent.id}/export`);
    expect(file.jobs).toEqual([expect.objectContaining({ effort: "medium", workflow: expect.objectContaining({ name: "Undrawn" }) })]);
    const made = await client.call<AgentView>("POST", "/api/agents/import", file);
    expect((await load("agent", made.id)).doc.workflows.map(sameJob)).toEqual([sameJob(workflow("wt1"))]);
    for (const each of [copy, made]) {
      const jobs = await client.call<{ name: string; on: boolean; effort: string }[]>("GET", `/api/agents/${each.id}/jobs`);
      expect(jobs.map((job) => [job.name, job.on])).toEqual([["Morning check", false], ["Undrawn", false]]);
      expect(jobs[1]!.effort).toBe("medium");
    }
    // Changing the copy's job leaves the original alone.
    await save("agent", copy.id, { ...sample, workflows: [{ ...copied[0]!, name: "Renamed" }] });
    expect((await load("agent", agent.id)).doc.workflows[0]!.name).toBe("Morning check");
  });

  it("go with the workspace that holds them", async () => {
    const group = await workspace("Flows to delete");
    await save("board", boardOf(group), { ...sample, workflows: [workflow("wg1")] });
    await client.call("DELETE", `/api/groups/${group.id}`);
    const again = await workspace("Flows to delete");
    expect((await load("board", boardOf(again))).doc.workflows).toEqual([]);
    expect((await refusal(client.call("GET", `/api/jobs/wg1`))).status).toBe(404);
  });

  it("keep the drawing when the agent running a workspace's workflow is deleted", async () => {
    const group = await workspace("Runners");
    const runner = await client.createAgent({ name: "runner", start: false, groupId: group.id });
    await save("board", boardOf(group), { ...sample, workflows: [workflow("wr1", runner.id)] });
    await client.call("DELETE", `/api/agents/${runner.id}`);
    // The drawing is not rewritten; the check reports that the agent has gone.
    const board = await load("board", boardOf(group));
    expect(board.doc.workflows[0]!.runnerId).toBe(runner.id);
    const members = (await client.call<GroupView[]>("GET", "/api/groups")).find((each) => each.id === group.id)!.members;
    expect(checkWorkflow(board.doc.workflows[0]!, { members }).map((problem) => problem.message)).toEqual([
      "The agent chosen to run this job is no longer in the workspace. Choose another.",
    ]);
  });
});

describe("two tabs saving the same board", () => {
  it("refuses a save made on a version that is no longer the newest", async () => {
    const agent = await client.createAgent({ name: "two-tabs", start: false });
    const first = await client.call<BoardView>("PUT", `/api/boards/agent/${agent.id}`, { doc: sample, version: 0 });
    expect(first.version).toBe(1);
    // The other tab still holds version 0.
    const stale = await refusal(
      client.call<BoardView>("PUT", `/api/boards/agent/${agent.id}`, { doc: { ...sample, items: [] , arrows: [] }, version: 0 }),
    );
    expect(stale.status).toBe(409);
    expect(stale.message).toContain("another tab");
    expect((await load("agent", agent.id)).doc).toEqual(sample);
    // A save without a version is not understood.
    expect((await refusal(client.call("PUT", `/api/boards/agent/${agent.id}`, { doc: sample }))).status).toBe(400);
  });
});

describe("a workspace whiteboard from before workspaces could have several", () => {
  it("opens, saves, renames and deletes for good after Catervas is brought up to date", async () => {
    const oldHome = tempHome();
    // A database as Catervas kept it before: the boards table without names, nine
    // steps done, and a workspace whose one board was saved with the old id.
    const fresh = new Store(path.join(oldHome, "catervas.db"));
    fresh.close();
    const db = new Database(path.join(oldHome, "catervas.db"));
    db.exec(`DROP TABLE workflows; DROP TABLE boards;`);
    db.exec(`ALTER TABLE agents DROP COLUMN mode_chosen_at;`);
    db.exec(`ALTER TABLE groups DROP COLUMN position;`);
    db.exec(`ALTER TABLE agents DROP COLUMN seq_floor;`);
    db.exec(`ALTER TABLE sessions DROP COLUMN remote;`);
    // Folders came in a later step too.
    db.exec(`ALTER TABLE workspace_items DROP COLUMN folder_id; DROP TABLE workspace_folders;`);
    db.exec(`CREATE TABLE boards (
       id TEXT PRIMARY KEY, owner_id TEXT NOT NULL,
       group_id TEXT REFERENCES groups(id) ON DELETE CASCADE,
       agent_id TEXT REFERENCES agents(id) ON DELETE CASCADE,
       doc TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL,
       CHECK ((group_id IS NULL) <> (agent_id IS NULL)));`);
    db.exec(`CREATE TABLE workflows (
       board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
       id TEXT NOT NULL, owner_id TEXT NOT NULL, position INTEGER NOT NULL,
       spec TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (board_id, id));`);
    db.prepare(`INSERT INTO groups (id, owner_id, name, spec, created_at) VALUES ('grp_old', 'local', 'Old team', ?, 1)`).run(
      JSON.stringify({ id: "grp_old", ownerId: "local", name: "Old team" }),
    );
    db.prepare(
      `INSERT INTO boards (id, owner_id, group_id, agent_id, doc, version, updated_at) VALUES ('workspace:grp_old', 'local', 'grp_old', NULL, ?, 2, 5)`,
    ).run(JSON.stringify({ items: sample.items, arrows: [] }));
    db.pragma("user_version = 9");
    db.close();

    let old = await boot(oldHome);
    try {
      const listed = (await old.call<GroupView[]>("GET", "/api/groups"))[0]!;
      expect(listed.boards).toEqual([{ id: "workspace:grp_old", name: "Whiteboard", workflows: 0 }]);
      // The id holds a colon, so the dashboard sends it encoded.
      const at = `/api/boards/board/${encodeURIComponent("workspace:grp_old")}`;
      const loaded = await old.call<BoardView>("GET", at);
      expect(loaded).toMatchObject({ version: 2, title: "Whiteboard", groupId: "grp_old" });
      expect(loaded.doc.items).toEqual(sample.items);
      const saved = await old.call<BoardView>("PUT", at, { doc: { ...sample, workflows: [workflow()] }, version: 2 });
      expect(saved.version).toBe(3);
      expect((await old.call<BoardView>("PATCH", at, { name: "Plans" })).title).toBe("Plans");
      await old.call("DELETE", at);
      expect((await old.call<GroupView[]>("GET", "/api/groups"))[0]!.boards).toEqual([]);
      await old.daemon.close();
      old = await boot(oldHome);
      expect((await old.call<GroupView[]>("GET", "/api/groups"))[0]!.boards).toEqual([]);
      expect((await refusal(old.call("GET", at))).status).toBe(404);
    } finally {
      await old.daemon.close();
      fs.rmSync(oldHome, { recursive: true, force: true });
    }
  });
});
