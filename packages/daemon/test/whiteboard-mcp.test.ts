import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { BoardDoc } from "@catervas/core";
import {
  startDaemon,
  WHITEBOARD_CONNECTOR,
  setWhiteboardAskWait,
  type AgentView,
  type BoardView,
  type GroupView,
} from "../src/index.js";
import { Client, sleep, tempHome } from "./helpers.js";

/**
 * Agents drawing on whiteboards through the catervas-whiteboard connector.
 *
 */

let client: Client;
let billing: GroupView;
/** In billing, asking before anything that needs it. */
let alice: AgentView;
let bob: AgentView;
/** In billing, with "Allow everything". */
let trusted: AgentView;
/** In no workspace. */
let loner: AgentView;

interface Server {
  name: string;
  url: string;
  headers: { name: string; value: string }[];
}

async function serverOf(agent: AgentView): Promise<Server> {
  const servers: Server[] = await client.connectors(agent.id);
  const server = servers.find((each) => each.name === WHITEBOARD_CONNECTOR);
  if (!server) throw new Error(`${agent.name} was not given the whiteboard connector.`);
  return server;
}

const servers = new Map<string, Server>();

async function rpc(agent: AgentView, method: string, params: Record<string, unknown> = {}, authorization?: string): Promise<any> {
  const server = servers.get(agent.id) ?? (await serverOf(agent));
  servers.set(agent.id, server);
  const response = await fetch(server.url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: authorization ?? server.headers[0]!.value },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (response.status !== 200) return { status: response.status };
  return (await response.json()).result;
}

/** Call a tool the way the agent's harness would; a refusal comes back as `{ error }`. */
async function tool(agent: AgentView, name: string, args: Record<string, unknown> = {}): Promise<any> {
  const result = await rpc(agent, "tools/call", { name, arguments: args });
  const text = result.content[0].text as string;
  return result.isError ? { error: text } : JSON.parse(text);
}

const boardOf = (kind: string, id: string) => client.call<BoardView>("GET", `/api/boards/${kind}/${id}`);

const pipeline = {
  title: "Sales report pipeline",
  boxes: [
    { id: "extract", text: "Read the day's orders from the shop" },
    { id: "clean", text: "Remove test orders and fix currencies" },
    { id: "load", text: "Load into the warehouse" },
    { id: "report", text: "Send the morning report", shape: "ellipse" },
  ],
  arrows: [
    { from: "extract", to: "clean", label: "every hour" },
    { from: "clean", to: "load" },
    { from: "load", to: "report" },
  ],
};

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
  billing = await client.call<GroupView>("POST", "/api/groups", { name: "billing" });
  // A new workspace has no whiteboard, so it gets the one the tests draw on.
  await client.call("POST", `/api/groups/${billing.id}/boards`, {});
  // A workspace holds one agent that the person talks to, alice; bob and trusted only run jobs.
  bob = await client.jobsAgent({ name: "bob", groupId: billing.id });
  trusted = await client.jobsAgent({ name: "trusted", groupId: billing.id, approvals: "auto-all" });
  alice = await client.createAgent({ name: "alice", groupId: billing.id });
  loner = await client.createAgent({ name: "loner" });
});

afterAll(async () => {
  setWhiteboardAskWait(50_000);
  await client.destroyAll();
  await client.daemon.close();
});

describe("the whiteboard connector", () => {
  it("is given to every agent, in a workspace or not", async () => {
    expect((await serverOf(alice)).url).toContain(`/agent/${alice.id}/whiteboard`);
    expect((await serverOf(loner)).url).toContain(`/agent/${loner.id}/whiteboard`);
  });

  it("refuses a request without the agent's own secret", async () => {
    const answer = await rpc(alice, "tools/list", {}, "Bearer wrong");
    expect(answer.status).toBe(401);
  });

  it("refuses one agent's secret at another agent's address", async () => {
    const alices = (servers.get(alice.id) ?? (await serverOf(alice))).headers[0]!.value;
    const answer = await rpc(bob, "tools/list", {}, alices);
    expect(answer.status).toBe(401);
  });

  it("never reaches another workspace's whiteboards, by id or by name", async () => {
    const other = await client.call<GroupView>("POST", "/api/groups", { name: "website" });
    await client.call("POST", `/api/groups/${other.id}/boards`, {});
    const outsider = await client.createAgent({ name: "outsider", groupId: other.id });
    const billingBoards = (await tool(alice, "list_whiteboards")) as { id: string; name: string }[];
    expect(billingBoards.length).toBeGreaterThan(0);
    for (const board of billingBoards) {
      expect((await tool(outsider, "read_whiteboard", { whiteboard: board.id })).error).toContain("that you can reach");
      expect((await tool(loner, "draw_diagram", { ...pipeline, whiteboard: board.id })).error).toContain("that you can reach");
    }
    expect((await tool(outsider, "list_whiteboards")).map((board: { id: string }) => board.id)).not.toContain(billingBoards[0]!.id);
  });

  it("does not offer an agent in no workspace a way to make a second whiteboard", async () => {
    const own = (await rpc(loner, "tools/list")).tools.map((each: { name: string }) => each.name);
    expect(own).not.toContain("create_whiteboard");
    expect(own).toContain("draw_diagram");
    const workspace = (await rpc(alice, "tools/list")).tools.map((each: { name: string }) => each.name);
    expect(workspace).toContain("create_whiteboard");
  });

  it("lets an agent in a workspace rename a whiteboard, and only one it can reach", async () => {
    const made = await tool(alice, "create_whiteboard", { name: "Rough plans" });
    const renamed = await tool(alice, "rename_whiteboard", { whiteboard: "Rough plans", name: "  Sales plans  " });
    expect(renamed).toMatchObject({ id: made.id, name: "Sales plans" });
    expect(renamed.message).toContain('"Rough plans" is now called "Sales plans"');
    expect((await boardOf("board", made.id)).title).toBe("Sales plans");
    expect((await tool(bob, "list_whiteboards")).map((board: { name: string }) => board.name)).toContain("Sales plans");

    // By id too, and an empty name is refused in plain words.
    expect(await tool(alice, "rename_whiteboard", { whiteboard: made.id, name: "Sales" })).toMatchObject({ name: "Sales" });
    expect((await tool(alice, "rename_whiteboard", { whiteboard: made.id, name: "  " })).error).toBe("A whiteboard needs a name.");
    expect((await tool(alice, "rename_whiteboard", { whiteboard: made.id })).error).toContain('"name" must be text');

    // An agent in another workspace cannot reach it, by id or by name.
    const other = await client.call<GroupView>("POST", "/api/groups", { name: "marketing" });
    const stranger = await client.createAgent({ name: "stranger", groupId: other.id });
    expect((await tool(stranger, "rename_whiteboard", { whiteboard: made.id, name: "Mine" })).error).toContain("that you can reach");
    expect((await tool(stranger, "rename_whiteboard", { whiteboard: "Sales", name: "Mine" })).error).toContain("that you can reach");
    expect((await boardOf("board", made.id)).title).toBe("Sales");
  });

  it("does not offer an agent in no workspace a way to rename its one whiteboard", async () => {
    const own = (await rpc(loner, "tools/list")).tools.map((each: { name: string }) => each.name);
    expect(own).not.toContain("rename_whiteboard");
    expect((await rpc(alice, "tools/list")).tools.map((each: { name: string }) => each.name)).toContain("rename_whiteboard");
    expect((await tool(loner, "rename_whiteboard", { name: "Mine" })).error).toContain('no tool named "rename_whiteboard"');
  });

  it("keeps its name from connectors in the library", async () => {
    await expect(
      client.call("POST", "/api/connectors", { name: WHITEBOARD_CONNECTOR, kind: "http", url: "https://example.com/mcp" }),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("an agent drawing", () => {
  it("draws a diagram on its own whiteboard, laid out by Catervas, and reads it back", async () => {
    const drawn = await tool(loner, "draw_diagram", pipeline);
    expect(drawn.whiteboard).toBe("Whiteboard");
    const board = await boardOf("agent", loner.id);
    const items = board.doc.items.filter((item) => item.drawing === drawn.drawing);
    // A title and four boxes, every one marked with who drew it.
    expect(items).toHaveLength(5);
    expect(items.every((item) => item.by === "loner")).toBe(true);
    expect(items.find((item) => item.id === drawn.drawing)!.text).toBe("Sales report pipeline");
    // Left to right: each box starts further right than the one before it.
    const x = (id: string) => items.find((item) => item.id === `${drawn.drawing}-${id}`)!.x;
    expect(x("extract")).toBeLessThan(x("clean"));
    expect(x("clean")).toBeLessThan(x("load"));
    expect(x("load")).toBeLessThan(x("report"));
    expect(board.doc.arrows.filter((arrow) => arrow.drawing === drawn.drawing)).toHaveLength(3);

    const read = await tool(loner, "read_whiteboard");
    expect(read.drawings).toEqual([
      expect.objectContaining({
        id: drawn.drawing,
        title: "Sales report pipeline",
        by: "loner",
        arrows: expect.arrayContaining([{ from: "extract", to: "clean", label: "every hour" }]),
      }),
    ]);
    expect(read.drawings[0].boxes.map((box: { id: string }) => box.id)).toEqual(["extract", "clean", "load", "report"]);
  });

  it("places a new drawing beside what is already on the board, never over it", async () => {
    const before = await boardOf("agent", loner.id);
    const right = Math.max(...before.doc.items.map((item) => item.x + item.width));
    const drawn = await tool(loner, "draw_diagram", { ...pipeline, title: "Second plan" });
    const after = await boardOf("agent", loner.id);
    const added = after.doc.items.filter((item) => item.drawing === drawn.drawing);
    expect(Math.min(...added.map((item) => item.x))).toBeGreaterThan(right);
  });

  it("offers the system symbols and draws them", async () => {
    const tools = (await rpc(loner, "tools/list")).tools as { name: string; inputSchema: any }[];
    const draw = tools.find((each) => each.name === "draw_diagram")!;
    expect(draw.inputSchema.properties.boxes.items.properties.shape.enum).toEqual(
      expect.arrayContaining(["database", "bucket", "queue", "cloud", "document", "person", "note"]),
    );
    const drawn = await tool(loner, "draw_diagram", {
      title: "Upload path",
      boxes: [
        { id: "user", text: "Customer", shape: "person" },
        { id: "files", text: "Photo storage", shape: "bucket" },
        { id: "db", text: "Orders database", shape: "database" },
      ],
      arrows: [
        { from: "user", to: "files", label: "uploads" },
        { from: "files", to: "db" },
      ],
    });
    const read = await tool(loner, "read_whiteboard");
    const boxes = read.drawings.find((each: { id: string }) => each.id === drawn.drawing).boxes;
    expect(boxes.map((each: { shape: string }) => each.shape)).toEqual(["person", "bucket", "database"]);
  });

  it("draws technology logos on symbols and on their own, reads them back, and keeps a redrawing's logos", async () => {
    const tools = (await rpc(loner, "tools/list")).tools as { name: string; inputSchema: any }[];
    const fields = tools.find((each) => each.name === "draw_diagram")!.inputSchema.properties.boxes.items.properties;
    expect(fields.logo.enum).toEqual(expect.arrayContaining(["nodejs", "kubernetes", "rust", "postgresql", "aws"]));
    expect(fields.shape.enum).toEqual(expect.arrayContaining(["container", "worker", "firewall", "logo"]));
    const groupFields = tools.find((each) => each.name === "draw_diagram")!.inputSchema.properties.groups.items.properties;
    expect(groupFields.logo.enum).toEqual(expect.arrayContaining(["kubernetes", "aws"]));
    const drawing = {
      title: "Orders on Kubernetes",
      groups: [{ id: "cluster", title: "Cluster", logo: "kubernetes" }],
      boxes: [
        { id: "api", text: "Orders API", shape: "container", logo: "Node.js", group: "cluster" },
        { id: "k8s", text: "Cluster", logo: "k8s" },
        { id: "db", text: "Orders", shape: "database", logo: "postgres" },
      ],
      arrows: [{ from: "api", to: "db" }],
    };
    const drawn = await tool(loner, "draw_diagram", drawing);
    expect(drawn.message).not.toContain("no logo");
    const boxesOf = async () =>
      (await tool(loner, "read_whiteboard")).drawings.find((each: { id: string }) => each.id === drawn.drawing).boxes as {
        id: string;
        shape: string;
        logo?: string;
      }[];
    expect((await boxesOf()).map(({ id, shape, logo }) => ({ id, shape, logo }))).toEqual([
      { id: "api", shape: "container", logo: "nodejs" },
      { id: "k8s", shape: "logo", logo: "kubernetes" },
      { id: "db", shape: "database", logo: "postgresql" },
    ]);
    // What an agent reads back can be given straight to redraw_diagram, and the logos stay.
    const read = await boxesOf();
    const readGroups = (await tool(loner, "read_whiteboard")).drawings.find((each: { id: string }) => each.id === drawn.drawing).groups;
    await tool(loner, "redraw_diagram", { drawing: drawn.drawing, title: drawing.title, boxes: read, groups: readGroups, arrows: drawing.arrows });
    expect((await boxesOf()).map((each) => each.logo)).toEqual(["nodejs", "kubernetes", "postgresql"]);
    const groups = (await tool(loner, "read_whiteboard")).drawings.find((each: { id: string }) => each.id === drawn.drawing).groups;
    expect(groups).toEqual([{ id: "cluster", title: "Cluster", logo: "kubernetes" }]);
  });

  it("draws a box whose logo Catervas does not have without it, and says so", async () => {
    const drawn = await tool(loner, "draw_diagram", {
      title: "Summaries",
      boxes: [
        { id: "llm", text: "Order summaries", shape: "ai", logo: "openai" },
        { id: "mystery", text: "Something", logo: "zzqxv" },
        { id: "remark", text: "A remark", shape: "note", logo: "rust" },
      ],
    });
    expect(drawn.drawing).toBeTruthy();
    expect(drawn.message).toContain('There is no logo "openai", so the box "llm" was drawn without one.');
    expect(drawn.message).toContain('There is no logo "zzqxv"');
    expect(drawn.message).toContain('The box "remark" is a note');
    const boxes = (await tool(loner, "read_whiteboard")).drawings.find((each: { id: string }) => each.id === drawn.drawing).boxes;
    expect(boxes.map((each: { shape: string; logo?: string }) => [each.shape, each.logo])).toEqual([
      ["ai", undefined],
      ["rounded", undefined],
      ["note", undefined],
    ]);
  });

  it("draws groups, and explains a box put in a group that does not exist", async () => {
    const drawn = await tool(loner, "draw_diagram", {
      title: "Grouped",
      groups: [{ id: "data", title: "Where data is kept" }],
      boxes: [
        { id: "api", text: "Shop service" },
        { id: "db", text: "Orders database", shape: "database", group: "data" },
      ],
      arrows: [{ from: "api", to: "db" }],
    });
    const read = await tool(loner, "read_whiteboard");
    const summary = read.drawings.find((each: { id: string }) => each.id === drawn.drawing);
    expect(summary.groups).toEqual([{ id: "data", title: "Where data is kept" }]);
    expect(summary.boxes.find((each: { id: string }) => each.id === "db").group).toBe("data");
    const refused = await tool(loner, "draw_diagram", { title: "Bad", boxes: [{ id: "a", text: "A", group: "nowhere" }] });
    expect(refused.error).toContain('is in the group "nowhere", but no group has that id');
  });

  it("explains what is wrong with a drawing it cannot make", async () => {
    const refused = await tool(loner, "draw_diagram", {
      title: "Broken",
      boxes: [{ id: "a", text: "A" }],
      arrows: [{ from: "a", to: "nowhere" }],
    });
    expect(refused.error).toContain('names "nowhere", but no box has that id');
  });

  it("must say which whiteboard when its workspace has several, and can make one", async () => {
    const made = await tool(alice, "create_whiteboard", { name: "Plans" });
    expect(made.name).toBe("Plans");
    const unclear = await tool(alice, "draw_diagram", pipeline);
    expect(unclear.error).toContain("say which one");
    const drawn = await tool(alice, "draw_diagram", { ...pipeline, whiteboard: "Plans" });
    expect(drawn.whiteboard).toBe("Plans");
    const listed = await tool(bob, "list_whiteboards");
    expect(listed.find((board: { name: string }) => board.name === "Plans").drawings).toEqual([
      { id: drawn.drawing, title: "Sales report pipeline", by: "alice" },
    ]);
  });

  it("redraws a drawing in its place", async () => {
    const drawn = await tool(alice, "draw_diagram", { ...pipeline, title: "To redraw", whiteboard: "Plans" });
    const scope = (await tool(alice, "list_whiteboards")).find((board: { name: string }) => board.name === "Plans").id;
    const before = (await boardOf("board", scope)).doc.items.find((item) => item.id === drawn.drawing)!;
    await tool(alice, "redraw_diagram", {
      whiteboard: "Plans",
      drawing: drawn.drawing,
      title: "Redrawn",
      direction: "down",
      boxes: [
        { id: "a", text: "First" },
        { id: "b", text: "Second" },
      ],
      arrows: [{ from: "a", to: "b" }],
    });
    const after = (await boardOf("board", scope)).doc;
    const title = after.items.find((item) => item.id === drawn.drawing)!;
    expect(title).toMatchObject({ text: "Redrawn", x: before.x, y: before.y });
    const parts = after.items.filter((item) => item.drawing === drawn.drawing);
    expect(parts).toHaveLength(3);
    // Top to bottom this time.
    const y = (id: string) => parts.find((item) => item.id === `${drawn.drawing}-${id}`)!.y;
    expect(y("a")).toBeLessThan(y("b"));
  });

  it("removes its own drawing without asking, but asks before removing another agent's", async () => {
    const own = await tool(bob, "draw_diagram", { ...pipeline, title: "Bob's", whiteboard: "Plans" });
    expect((await tool(bob, "remove_diagram", { whiteboard: "Plans", drawing: own.drawing })).removed).toBe(true);

    const alices = await tool(alice, "draw_diagram", { ...pipeline, title: "Alice's", whiteboard: "Plans" });
    setWhiteboardAskWait(5_000);
    const call = tool(bob, "remove_diagram", { whiteboard: "Plans", drawing: alices.drawing });
    let asked: { id: string; tool: string } | undefined;
    for (let tries = 0; tries < 200 && !asked; tries++) {
      [asked] = (await client.agent(bob.id)).pendingPermissions as { id: string; tool: string }[];
      if (!asked) await sleep(20);
    }
    expect(asked!.tool).toBe('remove the drawing "Alice\'s" by alice on the whiteboard "Plans"');
    await client.call("POST", `/api/agents/${bob.id}/permissions/${asked!.id}`, { optionId: "reject" });
    expect((await call).removed).toBe(false);

    // With full access, it goes straight away.
    expect((await tool(trusted, "remove_diagram", { whiteboard: "Plans", drawing: alices.drawing })).removed).toBe(true);
  });

  it("never changes the owner's own things or the workflows, and keeps a change the owner saved just before", async () => {
    const owner: BoardDoc = {
      items: [{ id: "mine", kind: "note", x: 0, y: 0, width: 200, height: 120, text: "My own note", tone: "plain" }],
      arrows: [],
      workflows: [],
    };
    const current = await boardOf("agent", loner.id);
    await client.call("PUT", `/api/boards/agent/${loner.id}`, { doc: { ...current.doc, items: [...current.doc.items, ...owner.items] }, version: current.version });
    await tool(loner, "draw_diagram", { ...pipeline, title: "Third plan" });
    const after = await boardOf("agent", loner.id);
    expect(after.doc.items.find((item) => item.id === "mine")).toMatchObject({ text: "My own note", x: 0, y: 0 });
    expect(after.version).toBe(current.version + 2);
  });

  it("reaches an open dashboard as a live message", async () => {
    const socket = new WebSocket(`ws://127.0.0.1:${client.daemon.port}/api/stream`, { headers: { authorization: `Bearer ${client.daemon.token}` } });
    const seen = new Promise<BoardView>((resolve) => {
      socket.on("message", (data) => {
        const message = JSON.parse(String(data));
        if (message.type === "board" && message.board.scope.id === loner.id) resolve(message.board);
      });
    });
    await new Promise((resolve) => socket.once("open", resolve));
    const drawn = await tool(loner, "draw_diagram", { ...pipeline, title: "Live" });
    const board = await seen;
    socket.close();
    expect(board.doc.items.some((item) => item.id === drawn.drawing)).toBe(true);
  });
});
