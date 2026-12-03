import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentPaths, type Design } from "@catervas/core";
import { setDeleteWait } from "../src/workspace-mcp.js";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type WorkspaceItem } from "../src/index.js";
import { Client, PNG, tempHome } from "./helpers.js";

let home: string;
let client: Client;
let launch: GroupView;
let other: GroupView;
let alice: Mcp;
let carol: Mcp;
let aliceAgent: AgentView;

/** The workspace connector, the way the agent's harness would reach it. */
class Mcp {
  private next = 1;
  constructor(
    readonly url: string,
    readonly authorization: string,
  ) {}

  static async of(agent: AgentView): Promise<Mcp> {
    const session = await client.newSession(agent.id);
    const servers = JSON.parse(await client.ask(agent.id, session.id, "connectors")) as {
      name: string;
      url: string;
      headers: { name: string; value: string }[];
    }[];
    const server = servers.find((each) => each.name === WORKSPACE_CONNECTOR)!;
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

const content = async (id: string) => (await client.call<WorkspaceItem>("GET", `/api/items/${id}`)).content as Design;

beforeAll(async () => {
  home = tempHome();
  client = new Client(await startDaemon({ home, port: 0 }));
  launch = await client.call("POST", "/api/groups", { name: "launch" });
  other = await client.call("POST", "/api/groups", { name: "other" });
  aliceAgent = await client.createAgent({ name: "alice", groupId: launch.id });
  alice = await Mcp.of(aliceAgent);
  carol = await Mcp.of(await client.createAgent({ name: "carol", groupId: other.id }));
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("slides and creatives an agent makes", () => {
  it("offers the design tools", async () => {
    const tools = (await alice.rpc("tools/list")).tools.map((tool: { name: string }) => tool.name);
    for (const name of ["create_design", "read_design", "add_slide", "change_slide", "delete_slide", "add_pieces", "change_pieces", "delete_pieces", "add_picture"]) {
      expect(tools).toContain(name);
    }
  });

  it("makes slides from a layout, which the owner then finds in the workspace", async () => {
    const made = await alice.call("create_design", { name: "Launch deck", as: "slides", layout: "title", title: "Many agents, one computer", subtitle: "Launch review", background: "#0C0E10" });
    expect(made).toMatchObject({ name: "Launch deck", madeAs: "slides", size: { w: 1920, h: 1080 } });
    expect(made.slide.warnings).toEqual([]);
    expect(made.slide.pieces.map((piece: { text: string }) => piece.text)).toEqual(["Many agents, one computer", "Launch review"]);
    // On a dark page the layout chose light words.
    expect(made.slide.pieces[0]).toMatchObject({ color: "#E6E4DF", font: "space-grotesk" });

    const groups = await client.call<GroupView[]>("GET", "/api/groups");
    expect(groups.find((group) => group.id === launch.id)!.items).toMatchObject([{ id: made.id, kind: "design", madeAs: "slides", updatedBy: "alice" }]);
    const kept = await content(made.id);
    expect(kept).toMatchObject({ as: "slides", size: { w: 1920, h: 1080 } });
    expect(kept.pages[0]!.background).toBe("#0C0E10");
    const listed = await alice.call("list_items");
    expect(listed).toMatchObject([{ id: made.id, kind: "design", madeAs: "slides" }]);
  });

  it("refuses a second slide on a creative, which has one", async () => {
    const post = await alice.call("create_design", { name: "One slide post", as: "creative", size: "square" });
    expect(post.error).toBeUndefined();
    const refused = await alice.call("add_slide", { design: "One slide post" });
    expect(refused.error).toMatch(/is a creative, which has one slide/);
    expect(refused.error).toMatch(/create_design/);
  });

  it("asks for a size for a creative, and refuses a size or a layout it does not know", async () => {
    expect((await alice.call("create_design", { name: "Post", as: "creative" })).error).toMatch(/A creative needs a size/);
    expect((await alice.call("create_design", { name: "Post", as: "creative", size: "poster" })).error).toMatch(/no size named "poster"/);
    expect((await alice.call("create_design", { name: "Post", as: "creative", size: "square", layout: "collage" })).error).toMatch(/no layout named "collage"/);
    expect((await alice.call("create_design", { name: "Post", as: "creative", size: "square", background: "black" })).error).toMatch(/colour/);
    const made = await alice.call("create_design", { name: "Launch post", as: "creative", size: "portrait", layout: "statement", text: "Give every agent its own room." });
    expect(made).toMatchObject({ madeAs: "creative", size: { w: 1080, h: 1350 } });
    const wide = await alice.call("create_design", { name: "Banner", as: "creative", width: 1200, height: 628 });
    expect(wide.size).toEqual({ w: 1200, h: 628 });
  });

  it("adds pages from layouts and with its own pieces, and is told what looks wrong", async () => {
    const columns = await alice.call("add_slide", {
      design: "Launch deck",
      layout: "columns",
      heading: "How Catervas keeps them apart",
      columns: [{ heading: "A home", text: "Its own settings." }, { heading: "Ports", text: "Twenty each." }, { heading: "A workspace", text: "Shared on purpose." }],
      background: "#E6E4DF",
    });
    expect(columns.slideCount).toBe(2);
    expect(columns.slide).toMatchObject({ slide: 2, background: "#E6E4DF", warnings: [] });
    expect(columns.slide.pieces).toHaveLength(7);

    const own = await alice.call("add_slide", {
      design: "Launch deck",
      position: 1,
      pieces: [{ kind: "text", x: 1500, y: 100, w: 600, size: 60, text: "Too far right" }, { kind: "text", x: 100, y: 100, w: 600, size: 8, text: "Tiny" }],
    });
    expect(own.slide.slide).toBe(1);
    expect(own.slide.warnings.join(" ")).toMatch(/runs 180 units over the slide's edge/);
    expect(own.slide.warnings.join(" ")).toMatch(/hard to read/);
    expect(own.slide.pieces[0].height).toBeGreaterThan(0);
  });

  it("changes one piece and leaves the rest of the page as it was", async () => {
    const before = await alice.call("read_design", { design: "Launch deck", slide: "2" });
    const [title, subtitle] = before.slides[0].pieces;
    const changed = await alice.call("change_pieces", { design: "Launch deck", slide: "2", pieces: [{ id: title.id, text: "Each in its own room", size: 96 }] });
    expect(changed.pieceIds).toEqual([title.id]);
    const after = await alice.call("read_design", { design: "Launch deck", slide: before.slides[0].id });
    expect(after.slides[0].pieces[0]).toMatchObject({ id: title.id, text: "Each in its own room", size: 96, x: title.x, color: title.color });
    expect(after.slides[0].pieces[1]).toEqual(subtitle);
    expect(after.revision).toBe(before.revision + 1);
    expect((await alice.call("change_pieces", { design: "Launch deck", slide: "2", pieces: [{ id: "pc_nope", text: "x" }] })).error).toMatch(/no piece with the id "pc_nope"/);
    expect((await alice.call("change_pieces", { design: "Launch deck", slide: "2", pieces: [{ id: title.id, font: "comic" }] })).error).toMatch(/could not be changed/);
  });

  it("moves, copies and deletes pages, and keeps at least one", async () => {
    const copied = await alice.call("change_slide", { design: "Launch deck", slide: "3", copy: true, background: "#8FA396" });
    expect(copied.slideCount).toBe(4);
    expect(copied.slide).toMatchObject({ slide: 4, background: "#8FA396" });
    const moved = await alice.call("change_slide", { design: "Launch deck", slide: "4", position: 1 });
    expect(moved.slide.slide).toBe(1);
    expect((await alice.call("delete_slide", { design: "Launch deck", slide: "1" })).slideCount).toBe(3);
    expect((await alice.call("delete_slide", { design: "Launch post", slide: "1" })).error).toMatch(/at least one slide/);
    expect((await alice.call("change_slide", { design: "Launch deck", slide: "1" })).error).toMatch(/Say what to change/);
    expect((await alice.call("delete_pieces", { design: "Launch deck", slide: "1", ids: ["pc_nope"] })).error).toMatch(/no piece/);
  });

  it("adds a picture from its project folder and places it", async () => {
    const folder = agentPaths(aliceAgent.id, home).workspace;
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "dot.png"), PNG);
    const picture = await alice.call("add_picture", { path: "dot.png" });
    expect(picture).toMatchObject({ name: "dot.png", type: "image/png", width: 1, height: 1 });
    const placed = await alice.call("add_pieces", { design: "Launch post", slide: "1", pieces: [{ kind: "picture", x: 90, y: 90, w: 96, h: 96, file: picture.id }] });
    expect(placed.slide.pieces.at(-1)).toMatchObject({ kind: "picture", file: picture.id, fit: "fill" });
    // The picture is the workspace's: the dashboard can fetch it, and it is credited to the agent.
    expect(await client.call("GET", `/api/groups/${launch.id}/files`)).toMatchObject([{ id: picture.id, addedBy: "alice" }]);

    expect((await alice.call("add_pieces", { design: "Launch post", slide: "1", pieces: [{ kind: "picture", x: 0, y: 0, w: 9, h: 9, file: "file_nope" }] })).error).toMatch(/keeps no picture with the id "file_nope"/);
    expect((await alice.call("add_picture", { path: "/etc/hostname" })).error).toMatch(/inside your project folder/);
    expect((await alice.call("add_picture", { path: "missing.png" })).error).toMatch(/no file at/);
  });

  it("keeps one workspace's designs and pictures from another's agents", async () => {
    expect((await carol.call("read_design", { design: "Launch deck" })).error).toMatch(/nothing called "Launch deck"/);
    const deck = (await alice.call("list_items")).find((item: { name: string }) => item.name === "Launch deck");
    expect((await carol.call("read_design", { design: deck.id })).error).toMatch(/nothing called/);
    const [picture] = await client.call<{ id: string }[]>("GET", `/api/groups/${launch.id}/files`);
    const mine = await carol.call("create_design", { name: "Theirs", as: "slides" });
    expect((await carol.call("add_pieces", { design: mine.id, slide: "1", pieces: [{ kind: "picture", x: 0, y: 0, w: 9, h: 9, file: picture!.id }] })).error).toMatch(/keeps no picture/);
  });

  it("says what a thing is when a tool for another kind is used on it", async () => {
    await alice.call("create_page", { name: "Notes" });
    expect((await alice.call("read_design", { design: "Notes" })).error).toMatch(/"Notes" is a page, not a set of slides or a creative/);
    expect((await alice.call("read_page", { page: "Launch deck" })).error).toMatch(/"Launch deck" is slides, not a page/);
  });
});

describe("slides and creatives from the dashboard", () => {
  it("makes slides and a creative of a chosen size", async () => {
    const slides = await client.call<WorkspaceItem>("POST", `/api/groups/${launch.id}/designs`, { name: "Board update", as: "slides" });
    expect(slides).toMatchObject({ kind: "design", madeAs: "slides", updatedBy: null });
    expect((slides.content as Design).size).toEqual({ w: 1920, h: 1080 });
    const post = await client.call<WorkspaceItem>("POST", `/api/groups/${launch.id}/designs`, { name: "Story", as: "creative", size: "story" });
    expect((post.content as Design).size).toEqual({ w: 1080, h: 1920 });
    await expect(client.call("POST", `/api/groups/${launch.id}/designs`, { name: "Bad", as: "creative", width: 5, height: 5 })).rejects.toMatchObject({ status: 400 });
  });

  it("keeps the owner's change and an agent's change to different pieces", async () => {
    const read = await alice.call("read_design", { design: "Launch post", slide: "1" });
    const [statement, picture] = read.slides[0].pieces;
    // The owner moves the picture while the agent, who read the page earlier, rewrites the words.
    const moved = await client.call<WorkspaceItem>("POST", `/api/items/${read.item.id}/changes`, {
      change: { op: "changePieces", page: read.slides[0].id, changes: [{ id: picture.id, set: { x: 500 } }] },
    });
    expect(moved.updatedBy).toBeNull();
    await alice.call("change_pieces", { design: "Launch post", slide: "1", pieces: [{ id: statement.id, text: "A room of its own for every agent." }] });
    const kept = (await content(read.item.id)).pages[0]!.pieces;
    expect(kept.find((piece) => piece.id === picture.id)).toMatchObject({ x: 500 });
    expect(kept.find((piece) => piece.id === statement.id)).toMatchObject({ text: "A room of its own for every agent." });
  });

  it("refuses a change a design cannot hold, and a piece-by-piece change to a document", async () => {
    const deck = (await client.call<GroupView[]>("GET", "/api/groups")).find((group) => group.id === launch.id)!.items.find((item) => item.name === "Launch deck")!;
    await expect(client.call("POST", `/api/items/${deck.id}/changes`, { change: { op: "deletePieces", page: "1", ids: ["nope"] } })).rejects.toMatchObject({ status: 400 });
    const notes = (await client.call<GroupView[]>("GET", "/api/groups")).find((group) => group.id === launch.id)!.items.find((item) => item.name === "Notes")!;
    await expect(client.call("POST", `/api/items/${notes.id}/changes`, { change: { op: "deletePage", page: "1" } })).rejects.toMatchObject({ status: 400 });
  });

  it("asks the owner before an agent deletes slides, and names them as slides", async () => {
    // The tool stops waiting for the owner's answer at once, so the test does not wait a minute.
    setDeleteWait(100);
    const asked = alice.call("delete_item", { item: "Board update" });
    const events = await client.waitForEvents(aliceAgent.id, (all) => all.some((stored) => JSON.stringify(stored.event).includes("Board update")));
    expect(JSON.stringify(events.map((stored) => stored.event))).toMatch(/delete the slides \\?"Board update\\?" in this workspace/);
    expect(JSON.stringify(await asked)).toMatch(/Board update/);
  });
});

describe("what an agent last changed in a design", () => {
  let id: string;
  let page: string;
  let title: string;
  let subtitle: string;
  const change = (body: unknown) => client.call<WorkspaceItem>("POST", `/api/items/${id}/changes`, { change: body });

  beforeAll(async () => {
    const made = await alice.call("create_design", { name: "Undo deck", as: "slides", layout: "title", title: "First title", subtitle: "A line below" });
    id = made.id;
    page = made.slide.id;
    [title, subtitle] = made.slide.pieces.map((piece: { id: string }) => piece.id);
    // Making it is not a change to put back.
    await client.call("DELETE", `/api/items/${id}/agent-change`);
  });

  it("is kept with the design, and several in a row are put back together", async () => {
    await alice.call("change_pieces", { design: id, slide: page, pieces: [{ id: title, text: "Second title" }] });
    await alice.call("change_pieces", { design: id, slide: page, pieces: [{ id: title, text: "Third title", size: 50 }] });
    await alice.call("add_pieces", { design: id, slide: page, pieces: [{ kind: "shape", x: 0, y: 0, w: 40, h: 40 }] });
    const kept = await content(id);
    expect(kept.agentChange).toMatchObject({ by: "alice", pageId: page });
    expect(kept.agentChange!.pieceIds).toContain(title);
    expect(kept.pages[0]!.pieces).toHaveLength(3);

    const back = await client.call<WorkspaceItem>("POST", `/api/items/${id}/agent-change/undo`);
    expect(back.updatedBy).toBeNull();
    const design = back.content as Design;
    expect(design.agentChange).toBeUndefined();
    expect(design.pages[0]!.pieces).toHaveLength(2);
    expect(design.pages[0]!.pieces[0]).toMatchObject({ id: title, text: "First title" });
    expect((design.pages[0]!.pieces[0] as { size: number }).size).not.toBe(50);
    await expect(client.call("POST", `/api/items/${id}/agent-change/undo`)).rejects.toMatchObject({ status: 409 });
  });

  it("stays when the owner changes another piece, and goes when the owner changes the same one", async () => {
    await alice.call("change_pieces", { design: id, slide: page, pieces: [{ id: title, text: "The agent's title" }] });
    await change({ op: "changePieces", page, changes: [{ id: subtitle, set: { x: 400 } }] });
    expect((await content(id)).agentChange).toMatchObject({ by: "alice" });
    // Putting the agent's change back leaves the owner's change to the other piece alone.
    const back = (await client.call<WorkspaceItem>("POST", `/api/items/${id}/agent-change/undo`)).content as Design;
    expect(back.pages[0]!.pieces).toMatchObject([{ text: "First title" }, { x: 400 }]);

    await alice.call("change_pieces", { design: id, slide: page, pieces: [{ id: title, text: "The agent's title" }] });
    await change({ op: "changePieces", page, changes: [{ id: title, set: { text: "The owner's title" } }] });
    expect((await content(id)).agentChange).toBeUndefined();
  });

  it("is forgotten, and the change kept, when the owner says so", async () => {
    await alice.call("change_pieces", { design: id, slide: page, pieces: [{ id: subtitle, text: "Kept" }] });
    const kept = (await client.call<WorkspaceItem>("DELETE", `/api/items/${id}/agent-change`)).content as Design;
    expect(kept.agentChange).toBeUndefined();
    expect(kept.pages[0]!.pieces[1]).toMatchObject({ text: "Kept" });
  });

  it("is no longer offered once the owner has put something on a page the agent added", async () => {
    const added = await alice.call("add_slide", { design: id, layout: "statement", text: "The agent's page" });
    expect((await content(id)).agentChange).toMatchObject({ by: "alice" });
    // Putting the agent's change back would delete the page, and the owner's text box with it.
    await change({ op: "addPieces", page: added.slide.id, pieces: [{ kind: "text", x: 10, y: 10, w: 300, text: "The owner's own words" }] });
    const kept = await content(id);
    expect(kept.agentChange).toBeUndefined();
    expect(kept.pages).toHaveLength(2);
    await change({ op: "deletePage", page: added.slide.id });
  });

  it("puts a piece an agent deleted back under the pieces that were above it", async () => {
    const before = (await content(id)).pages[0]!.pieces.map((piece) => piece.id);
    await alice.call("delete_pieces", { design: id, slide: page, ids: [before[0]] });
    const back = (await client.call<WorkspaceItem>("POST", `/api/items/${id}/agent-change/undo`)).content as Design;
    expect(back.pages[0]!.pieces.map((piece) => piece.id)).toEqual(before);
  });

  it("refuses a change that would leave a design that cannot be opened, and the design still opens", async () => {
    const pieces = Array.from({ length: 301 }, () => ({ kind: "shape", x: 0, y: 0, w: 5, h: 5 }));
    expect((await alice.call("add_slide", { design: id, pieces })).error).toMatch(/up to 300 pieces/);
    expect((await alice.call("read_design", { design: id })).slideCount).toBe(1);
    await client.call("DELETE", `/api/items/${id}/agent-change`);
  });

  it("puts back a page an agent deleted and takes away one it added", async () => {
    const added = await alice.call("add_slide", { design: id, layout: "statement", text: "A new page" });
    await alice.call("delete_slide", { design: id, slide: "1" });
    expect((await content(id)).pages.map((each) => each.id)).toEqual([added.slide.id]);
    const back = (await client.call<WorkspaceItem>("POST", `/api/items/${id}/agent-change/undo`)).content as Design;
    expect(back.pages.map((each) => each.id)).toEqual([page]);
    expect(back.pages[0]!.pieces).toHaveLength(2);
  });
});

describe("asking an agent about a design from its page", () => {
  let id: string;
  let page: string;
  let piece: string;
  const said = async () => JSON.stringify((await client.events(aliceAgent.id)).map((stored) => stored.event));

  beforeAll(async () => {
    const made = await alice.call("create_design", { name: "Ask deck", as: "slides", layout: "title", title: "A title that is far too long" });
    id = made.id;
    page = made.slide.id;
    piece = made.slide.pieces[0].id;
  });

  it("sends the agent a message that names the design, the page and the piece", async () => {
    const answer = await client.call<{ sessionId: string; waiting: boolean }>("POST", `/api/items/${id}/ask`, { agentId: aliceAgent.id, pageId: page, pieceId: piece, text: "Make this shorter" });
    expect(answer.waiting).toBe(false);
    const all = await said();
    expect(all).toContain("Make this shorter");
    expect(all).toContain(`About the slides \\"Ask deck\\" (id ${id})`);
    expect(all).toContain(`the text piece with the id ${piece}`);
    expect(all).toContain("A title that is far too long");

    // The next request about the same design goes to the same conversation, and one about the whole page names no piece.
    const again = await client.call<{ sessionId: string }>("POST", `/api/items/${id}/ask`, { agentId: aliceAgent.id, pageId: page, text: "Use a dark background" });
    expect(again.sessionId).toBe(answer.sessionId);
    expect(await said()).toMatch(/page 1 \(id [^)]+\):\\n\\nUse a dark background/);
  });

  it("holds a request while the agent is in the middle of a reply, and sends it when the reply ends", async () => {
    const { sessionId } = await client.call<{ sessionId: string }>("POST", `/api/items/${id}/ask`, { agentId: aliceAgent.id, pageId: page, text: "First" });
    await client.waitForEvents(aliceAgent.id, (events) => events.filter((stored) => stored.event.type === "turn.end").length >= 3);
    await client.prompt(aliceAgent.id, sessionId, "stream 20 30");
    const held = await client.call<{ waiting: boolean }>("POST", `/api/items/${id}/ask`, { agentId: aliceAgent.id, pageId: page, pieceId: piece, text: "Held until the reply ends" });
    expect(held.waiting).toBe(true);
    expect(await said()).not.toContain("Held until the reply ends");
    await client.waitForEvents(aliceAgent.id, (events) => JSON.stringify(events.map((stored) => stored.event)).includes("Held until the reply ends"));
  });

  it("refuses an agent of another workspace, a piece that is gone, and an item that is no design", async () => {
    const outsider = (await client.call<AgentView[]>("GET", "/api/agents")).find((agent) => agent.name === "carol")!;
    await expect(client.call("POST", `/api/items/${id}/ask`, { agentId: outsider.id, pageId: page, text: "Hello" })).rejects.toMatchObject({ status: 403 });
    await expect(client.call("POST", `/api/items/${id}/ask`, { agentId: aliceAgent.id, pageId: page, pieceId: "pc_gone", text: "Hello" })).rejects.toMatchObject({ status: 404 });
    await expect(client.call("POST", `/api/items/${id}/ask`, { agentId: aliceAgent.id, pageId: "pg_gone", text: "Hello" })).rejects.toMatchObject({ status: 404 });
    await expect(client.call("POST", `/api/items/${id}/ask`, { agentId: aliceAgent.id, pageId: page, text: "  " })).rejects.toMatchObject({ status: 400 });
    const notes = (await alice.call("list_items")).find((item: { name: string }) => item.name === "Notes");
    await expect(client.call("POST", `/api/items/${notes.id}/ask`, { agentId: aliceAgent.id, pageId: page, text: "Hello" })).rejects.toMatchObject({ status: 400 });
  });

  it("refuses an agent that is not running, in a sentence", async () => {
    await client.call("POST", `/api/agents/${aliceAgent.id}/stop`);
    await expect(client.call("POST", `/api/items/${id}/ask`, { agentId: aliceAgent.id, pageId: page, text: "Hello" })).rejects.toThrow(/alice is not running/);
  });
});

