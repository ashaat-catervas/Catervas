import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { BoardDoc, checkWorkflow, type Workflow } from "@catervas/core";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type BoardView, type GroupView } from "../src/index.js";
import { setDeleteWait } from "../src/workspace-mcp.js";
import { Client, sleep, tempHome } from "./helpers.js";

/**
 * Jobs set up by typing to an agent of a workspace: the agent describes the
 * job to its catervas-workspace connector, and Catervas keeps it on its own.
 * It is drawn on one of the workspace's whiteboards only when the agent asks.
 */

let client: Client;
let billing: GroupView;
let website: GroupView;
let alice: AgentView;
let bob: AgentView;
let trusted: AgentView;
let carol: AgentView;

const servers = new Map<string, { url: string; authorization: string }>();

/** Call one of the workspace connector's tools the way the agent's harness would. */
async function rpc(agent: AgentView, method: string, params: Record<string, unknown>): Promise<any> {
  if (!servers.has(agent.id)) {
    const list = await client.connectors(agent.id);
    const server = list.find((each) => each.name === WORKSPACE_CONNECTOR)!;
    servers.set(agent.id, { url: server.url, authorization: server.headers[0]!.value });
  }
  const server = servers.get(agent.id)!;
  const response = await fetch(server.url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: server.authorization },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return (await response.json()).result;
}

async function tool(agent: AgentView, name: string, args: Record<string, unknown> = {}): Promise<any> {
  const result = await rpc(agent, "tools/call", { name, arguments: args });
  const text = result.content[0].text as string;
  return result.isError ? { error: text } : JSON.parse(text);
}

const group = async (id: string) => (await client.call<GroupView[]>("GET", "/api/groups")).find((each) => each.id === id)!;
const board = (id: string) => client.call<BoardView>("GET", `/api/boards/board/${id}`);
const firstBoard = async (g: GroupView) => (await group(g.id)).boards[0]!.id;

/** The ticket job of the spec, as an agent would describe it. */
const ticketJob = {
  name: "Ticket fixer",
  schedule: { days: "weekdays", time: "09:00" },
  steps: [
    { key: "pick", kind: "task", title: "Pick a ticket", instructions: "Take the oldest open ticket labelled easy." },
    { key: "fix", kind: "task", title: "Fix it", instructions: "Fix the ticket on a new branch." },
    { key: "tests", kind: "check", title: "Tests pass?", instructions: "Do all the tests pass?", yes: "review", no: "fix", repeat: ["no"] },
    { key: "review", kind: "ask", instructions: "Shall I open the pull request?", allowChanges: true, approve: "open", changes: "fix" },
    { key: "open", kind: "task", instructions: "Open the pull request." },
  ],
};

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
  billing = await client.call<GroupView>("POST", "/api/groups", { name: "billing" });
  website = await client.call<GroupView>("POST", "/api/groups", { name: "website" });
  // A new workspace has no whiteboard, so each gets the one the tests draw on.
  for (const each of [billing, website]) await client.call("POST", `/api/groups/${each.id}/boards`, {});
  // A workspace holds one agent that the person talks to, alice; bob and trusted only run jobs.
  bob = await client.jobsAgent({ name: "bob", groupId: billing.id });
  trusted = await client.jobsAgent({ name: "trusted", groupId: billing.id, approvals: "auto-all" });
  alice = await client.createAgent({ name: "alice", groupId: billing.id });
  carol = await client.createAgent({ name: "carol", groupId: website.id });
});

afterAll(async () => {
  setDeleteWait(50_000);
  await client.destroyAll();
  await client.daemon.close();
});

describe("an agent setting up a job the person asked for", () => {
  it("offers the job tools on the workspace connector, with effort and a drawing only when asked", async () => {
    const { tools } = await rpc(alice, "tools/list", {});
    const names = tools.map((each: { name: string }) => each.name);
    expect(names).toEqual(expect.arrayContaining(["list_jobs", "read_job", "create_job", "update_job", "delete_job"]));
    const create = tools.find((each: { name: string }) => each.name === "create_job");
    expect(Object.keys(create.inputSchema.properties)).toEqual(expect.arrayContaining(["effort", "draw_on"]));
    expect(create.inputSchema.properties.board).toBeUndefined();
    const update = tools.find((each: { name: string }) => each.name === "update_job");
    expect(Object.keys(update.inputSchema.properties)).toEqual(expect.arrayContaining(["effort", "draw_on", "remove_drawing"]));
    expect(update.inputSchema.required).toEqual(["job"]);
    // No job tool says a job lives on a whiteboard, and none calls a page a document.
    for (const each of tools.filter((one: { name: string }) => names.includes(one.name) && /_jobs?$/.test(one.name))) {
      expect(each.description).not.toMatch(/on (one of )?the workspace's whiteboards|from its whiteboard|document/i);
    }
    // The instructions send the agent to create_job for anything on a schedule; how jobs work is in create_job's own
    // description, because Claude Code cuts the instructions at 4,096 characters.
    const hello = await rpc(alice, "initialize", { protocolVersion: "2025-06-18" });
    expect(hello.instructions).toContain("Anything that should happen on a schedule");
    expect(hello.instructions).toContain("a job, with create_job");
    expect(hello.instructions).not.toContain("Jobs are drawn on the workspace's whiteboards");
    expect(create.description).toContain("never a scheduler of your own or of this computer");
    expect(create.description).toContain("It is drawn on no whiteboard unless the person asks for that");
    expect(create.description).toContain("A job you set up is switched on");
  });

  it("keeps the job on its own, drawn on no whiteboard, ready to run and run by the agent asked", async () => {
    const boardId = await firstBoard(billing);
    const before = await board(boardId);
    const made = await tool(alice, "create_job", ticketJob);
    expect(made).toMatchObject({ name: "Ticket fixer", drawnOn: null, runBy: "alice", ready: true, wakesUp: "on weekdays at 09:00", effort: "low", on: true });
    expect(made.message).toContain("it is switched on: it wakes up on weekdays at 09:00");
    expect(made.message).toContain("drawn on no whiteboard");
    // The whiteboard is left as it was.
    expect(await board(boardId)).toMatchObject({ version: before.version, doc: { workflows: [] } });
    expect((await group(billing.id)).boards[0]!.workflows).toBe(0);

    // The job itself, as the Jobs screen reads it.
    const job = await client.call<any>("GET", `/api/jobs/${made.id}`);
    expect(job).toMatchObject({ id: made.id, groupId: billing.id, on: true, agent: { id: alice.id, name: "alice" }, drawing: null, ready: true });
    expect(job.problems).toEqual([]);
    // The five steps listed, and the End Catervas added for the last task.
    expect(job.steps.map((step: { kind: string }) => step.kind)).toEqual(["task", "task", "check", "ask", "task", "end"]);
    expect(job.schedule).toEqual({ days: [1, 2, 3, 4, 5], time: "09:00" });
    // The No of the check is a Repeat arrow back to the fix.
    expect(job.steps[2]).toMatchObject({ no: job.steps[1].key, repeat: ["no"] });
    expect((await tool(bob, "list_jobs")).jobs).toEqual([expect.objectContaining({ name: "Ticket fixer", ready: true, runBy: "alice", drawnOn: null })]);
  });

  it("draws a job on a whiteboard when asked, beside what is already there", async () => {
    const boardId = await firstBoard(billing);
    const before = await board(boardId);
    const note = { id: "i_note", kind: "note", x: 0, y: 0, width: 220, height: 140, text: "Ideas", tone: "plain" };
    await client.call("PUT", `/api/boards/board/${boardId}`, { doc: { ...before.doc, items: [note] }, version: before.version });
    const made = await tool(alice, "create_job", { ...ticketJob, name: "Drawn fixer", draw_on: "Whiteboard" });
    expect(made).toMatchObject({ drawnOn: "Whiteboard", ready: true });
    const after = await board(boardId);
    expect(after.doc.items).toEqual([note]);
    expect(BoardDoc.safeParse(after.doc).success).toBe(true);
    const [workflow] = after.doc.workflows as Workflow[];
    // The drawing is the job: it has the job's id.
    expect(workflow!.id).toBe(made.id);
    expect(workflow!.x).toBeGreaterThanOrEqual(note.x + note.width);
    const ys = workflow!.steps.map((step) => step.y);
    expect([...ys]).toEqual([...ys].sort((a, b) => a - b));
    for (const step of workflow!.steps) {
      expect(step.x + step.width).toBeLessThanOrEqual(workflow!.width);
      expect(step.y + step.height).toBeLessThanOrEqual(workflow!.height);
    }
    expect((await group(billing.id)).boards[0]!.workflows).toBe(1);
    expect((await tool(alice, "create_job", { ...ticketJob, name: "Nowhere", draw_on: "Nope" })).error).toContain('no whiteboard called "Nope"');
  });

  it("refuses a job that is not ready to run, says what to fix by the agent's own step keys, and saves nothing", async () => {
    const before = (await tool(alice, "list_jobs")).jobs.length;
    const refused = await tool(alice, "create_job", {
      name: "Half done",
      schedule: { days: ["monday"], time: "08:00" },
      steps: [
        { key: "look", kind: "task", instructions: "" },
        { key: "ok", kind: "check", instructions: "Is it fine?", yes: "end" },
      ],
    });
    expect(refused.error).toContain("not saved");
    expect(refused.error).toContain('At step "look": Write what the agent should do');
    expect(refused.error).toContain('At step "ok": "Check" needs its "no" arrow.');
    expect((await tool(alice, "list_jobs")).jobs).toHaveLength(before);

    expect((await tool(alice, "create_job", { ...ticketJob, steps: [{ key: "a", kind: "task", instructions: "x", next: "nowhere" }] })).error).toBe(
      '"a" points to "nowhere", but no step has that key.',
    );
    expect((await tool(alice, "create_job", { ...ticketJob, steps: [{ key: "a", kind: "task", instructions: "x", yes: "end" }] })).error).toContain(
      '"a" has no way out called "yes"',
    );
    expect((await tool(alice, "create_job", { ...ticketJob, schedule: { days: "someday", time: "9" } })).error).toContain("could not be read");
    expect((await tool(alice, "create_job", { ...ticketJob, runner: "zed" })).error).toBe(
      'No agent of this workspace is called "zed". Its agents are: bob, trusted, alice.',
    );
    expect((await tool(alice, "create_job", { ...ticketJob, effort: "huge" })).error).toContain('"huge" is not an effort');
    expect((await tool(alice, "list_jobs")).jobs).toHaveLength(before);
  });

  it("lets the agent name another agent of the workspace to run it, and choose its effort", async () => {
    const made = await tool(alice, "create_job", {
      name: "Morning summary",
      runner: "bob",
      effort: "medium",
      schedule: { days: "every day", time: "07:30" },
      steps: [{ key: "sum", kind: "task", instructions: "Write a summary of yesterday's tickets." }],
    });
    expect(made).toMatchObject({ runBy: "bob", ready: true, wakesUp: "every day at 07:30", effort: "medium" });
    const read = await tool(bob, "read_job", { job: "Morning summary" });
    expect(read).toMatchObject({ effort: "medium", effortsOffered: ["low (Low)", "medium (Medium)", "high (High)"] });
    expect(await tool(bob, "update_job", { job: made.id, effort: "High" })).toMatchObject({ effort: "high" });
  });

  it("reads a job back in the form it takes, and changes it in place", async () => {
    const read = await tool(bob, "read_job", { job: "Drawn fixer" });
    expect(read).toMatchObject({ name: "Drawn fixer", drawnOn: "Whiteboard", runner: "alice", effort: "low", schedule: { days: [1, 2, 3, 4, 5], time: "09:00" } });
    expect(read.steps[0]).toMatchObject({ kind: "task", title: "Pick a ticket" });

    const boardId = await firstBoard(billing);
    const old = (await board(boardId)).doc.workflows.find((each) => each.id === read.id)!;
    // Given back unchanged with a new time, it draws the same job in the same place.
    const changed = await tool(bob, "update_job", { job: read.id, name: read.name, schedule: { ...read.schedule, time: "10:15" }, steps: read.steps });
    expect(changed).toMatchObject({ id: read.id, ready: true, wakesUp: "on weekdays at 10:15", runBy: "alice" });
    const now = (await board(boardId)).doc.workflows.find((each) => each.id === read.id)!;
    expect({ x: now.x, y: now.y }).toEqual({ x: old.x, y: old.y });
    expect(now.steps.map((step) => [step.kind, step.title, step.instructions])).toEqual(
      old.steps.map((step) => [step.kind, step.title, step.instructions]),
    );
    expect(now.links.map((link) => [link.exit, link.repeat])).toEqual(old.links.map((link) => [link.exit, link.repeat]));
    expect(now.steps[0]!.schedule!.time).toBe("10:15");

    // A change that would break it is refused and leaves it as it was.
    const broken = read.steps.map((step: { key: string }) => (step.key === read.steps[2].key ? { ...step, no: undefined, repeat: undefined } : step));
    expect((await tool(bob, "update_job", { job: read.id, name: read.name, schedule: read.schedule, steps: broken })).error).toContain("not saved");
    expect((await board(boardId)).doc.workflows.find((each) => each.id === read.id)!.steps[0]!.schedule!.time).toBe("10:15");
    // Name, schedule and steps go together.
    expect((await tool(bob, "update_job", { job: read.id, name: "Only a name" })).error).toContain("could not be read");
  });

  it("removes a drawing without touching the job, and draws it again on another whiteboard", async () => {
    const second = await client.call<BoardView>("POST", `/api/groups/${billing.id}/boards`, { name: "Releases" });
    const boardId = await firstBoard(billing);
    const read = await tool(alice, "read_job", { job: "Drawn fixer" });
    const removed = await tool(alice, "update_job", { job: read.id, remove_drawing: true });
    expect(removed).toMatchObject({ drawnOn: null, on: true, ready: true });
    expect((await board(boardId)).doc.workflows).toEqual([]);
    expect((await board(boardId)).doc.items.map((each) => each.id)).toEqual(["i_note"]);
    expect(await tool(alice, "read_job", { job: read.id })).toMatchObject({ on: true, steps: read.steps, schedule: { time: "10:15" } });
    expect(await tool(alice, "update_job", { job: read.id, draw_on: "Releases" })).toMatchObject({ drawnOn: "Releases" });
    expect((await board(second.scope.id)).doc.workflows.map((each) => each.id)).toEqual([read.id]);
    // Moved back to the first whiteboard, it leaves the second.
    expect(await tool(alice, "update_job", { job: read.id, draw_on: boardId })).toMatchObject({ drawnOn: "Whiteboard" });
    expect((await board(second.scope.id)).doc.workflows).toEqual([]);
    expect((await tool(alice, "update_job", { job: read.id, draw_on: "Releases", remove_drawing: true })).error).toContain("not both");
    await client.call("DELETE", `/api/boards/board/${second.scope.id}`);
  });

  it("keeps each workspace's jobs to itself", async () => {
    const theirs = await tool(alice, "read_job", { job: "Ticket fixer" });
    expect((await tool(carol, "list_jobs")).jobs).toEqual([]);
    expect((await tool(carol, "read_job", { job: theirs.id })).error).toContain("There is no job");
    expect((await tool(carol, "update_job", { job: theirs.id, ...ticketJob })).error).toContain("There is no job");
    expect((await tool(carol, "delete_job", { job: theirs.id })).error).toContain("There is no job");
    expect((await tool(carol, "create_job", { ...ticketJob, runner: "alice" })).error).toContain("No agent of this workspace");
    // Nor can a job be drawn on another workspace's whiteboard.
    const theirBoard = await firstBoard(billing);
    expect((await tool(carol, "create_job", { ...ticketJob, name: "x", draw_on: theirBoard })).error).toContain("no whiteboard called");
  });

  it("makes a job in a workspace with no whiteboard, and makes no whiteboard for it", async () => {
    for (const each of (await group(website.id)).boards) await client.call("DELETE", `/api/boards/board/${each.id}`);
    const job = { name: "Weekly release", schedule: { days: ["fri"], time: "16:00" }, steps: [{ key: "r", kind: "task", instructions: "Release." }] };
    expect(await tool(carol, "create_job", job)).toMatchObject({ drawnOn: null, ready: true });
    expect((await group(website.id)).boards).toEqual([]);
  });

  it("shows a change to a drawn job in every open dashboard at once, and an open tab's older save is refused", async () => {
    const boardId = await firstBoard(billing);
    const opened = await board(boardId);
    const socket = new WebSocket(client.daemon.url.replace("http", "ws") + "/api/stream", {
      headers: { authorization: `Bearer ${client.daemon.token}`, host: new URL(client.daemon.url).host },
    });
    await new Promise((resolve) => socket.on("open", resolve));
    const seen = new Promise<BoardView>((resolve) =>
      socket.on("message", (data) => {
        const message = JSON.parse(data.toString());
        if (message.type === "board" && message.board.scope.id === boardId) resolve(message.board);
      }),
    );
    await tool(alice, "create_job", { name: "Live", schedule: { days: "weekends", time: "12:00" }, steps: [{ key: "a", kind: "task", instructions: "Look." }], draw_on: "Whiteboard" });
    const live = await seen;
    socket.close();
    expect(live.doc.workflows.map((each) => each.name)).toContain("Live");
    // A tab that had the board open before the agent's change cannot save over it.
    await expect(client.call("PUT", `/api/boards/board/${boardId}`, { doc: opened.doc, version: opened.version })).rejects.toMatchObject({ status: 409 });
  });
});

describe("an agent deleting a job", () => {
  const pending = async (agentId: string) => (await client.agent(agentId)).pendingPermissions;
  async function question(agentId: string) {
    for (let tries = 0; tries < 200; tries++) {
      const [first] = await pending(agentId);
      if (first) return first;
      await sleep(20);
    }
    throw new Error("The owner was never asked.");
  }
  const names = async () => (await tool(alice, "list_jobs")).jobs.map((each: { name: string }) => each.name);
  const answer = (agentId: string, permissionId: string, optionId: string) =>
    client.call("POST", `/api/agents/${agentId}/permissions/${permissionId}`, { optionId });

  it("asks the owner first and deletes only on a yes", async () => {
    const call = tool(alice, "delete_job", { job: "Morning summary" });
    const asked = await question(alice.id);
    expect(asked.tool).toBe('delete the job "Morning summary"');
    expect(asked.toolKind).toBe("delete");
    expect(await names()).toContain("Morning summary");
    await answer(alice.id, asked.id, "allow");
    expect(await call).toMatchObject({ deleted: true });
    expect(await names()).not.toContain("Morning summary");
  });

  it("keeps the job when the owner says no", async () => {
    const call = tool(alice, "delete_job", { job: "Live" });
    const asked = await question(alice.id);
    expect(asked.tool).toBe('delete the job "Live", drawn on the whiteboard "Whiteboard"');
    await answer(alice.id, asked.id, "reject");
    expect(await call).toMatchObject({ deleted: false });
    expect(await names()).toContain("Live");
  });

  it("deletes at once for an agent with full access, with its drawing, leaving the rest of the board", async () => {
    const boardId = await firstBoard(billing);
    expect(await tool(trusted, "delete_job", { job: "Live" })).toMatchObject({ deleted: true });
    const after = await board(boardId);
    expect(after.doc.workflows.map((each) => each.name)).toEqual(["Drawn fixer"]);
    expect(after.doc.items.map((each) => each.id)).toEqual(["i_note"]);
    expect(await names()).not.toContain("Live");
  });
});
