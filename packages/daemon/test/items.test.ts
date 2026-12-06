import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import {
  startDaemon,
  WORKSPACE_CONNECTOR,
  type AgentView,
  type PageContent,
  type GroupView,
  type WorkspaceItem,
} from "../src/index.js";
import type { TableBook } from "@catervas/core";
import { Client, tempHome } from "./helpers.js";

let client: Client;
let billing: GroupView;
let website: GroupView;
/** In the billing workspace. */
let alice: AgentView;
let bob: AgentView;
/** In the website workspace. */
let carol: AgentView;
/** In no workspace. */
let loner: AgentView;

interface Server {
  name: string;
  url: string;
  headers: { name: string; value: string }[];
}

/** What the agent's harness was told about its connectors. */
async function connectorsSeenBy(agentId: string): Promise<Server[]> {
  return client.connectors(agentId);
}

/** The workspace connector, the way the agent's harness would reach it. */
class Mcp {
  private next = 1;
  constructor(
    readonly url: string,
    readonly authorization: string,
  ) {}

  static async of(agent: AgentView): Promise<Mcp> {
    const server = (await connectorsSeenBy(agent.id)).find((each) => each.name === WORKSPACE_CONNECTOR);
    if (!server) throw new Error(`${agent.name} was not given the workspace connector.`);
    return new Mcp(server.url, server.headers.find((h) => h.name === "Authorization")!.value);
  }

  async raw(body: unknown, authorization = this.authorization): Promise<Response> {
    return fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization },
      body: JSON.stringify(body),
    });
  }

  async rpc(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const response = await this.raw({ jsonrpc: "2.0", id: this.next++, method, params });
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

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
  billing = await client.call<GroupView>("POST", "/api/groups", { name: "billing" });
  website = await client.call<GroupView>("POST", "/api/groups", { name: "website" });
  // A workspace holds one agent that the person talks to; bob is its agent that only runs jobs.
  bob = await client.jobsAgent({ name: "bob", groupId: billing.id });
  alice = await client.createAgent({ name: "alice", groupId: billing.id });
  carol = await client.createAgent({ name: "carol", groupId: website.id });
  loner = await client.createAgent({ name: "loner" });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("a workspace's documents and spreadsheets in the dashboard", () => {
  it("are listed with the workspace, made, renamed and deleted", async () => {
    const made = await client.call<WorkspaceItem>("POST", `/api/groups/${website.id}/items`, {
      kind: "page",
      name: "Launch notes",
    });
    expect(made).toMatchObject({ kind: "page", name: "Launch notes", revision: 1, updatedBy: null });
    expect(made.content).toEqual({ markdown: "", blocks: null });

    let groups = await client.call<GroupView[]>("GET", "/api/groups");
    expect(groups.find((g) => g.id === website.id)!.items.map((i) => i.name)).toEqual(["Launch notes"]);
    expect(groups.find((g) => g.id === billing.id)!.items).toEqual([]);

    await client.call("PATCH", `/api/items/${made.id}`, { name: "Launch plan" });
    expect((await client.call<WorkspaceItem>("GET", `/api/items/${made.id}`)).name).toBe("Launch plan");

    await client.call("DELETE", `/api/items/${made.id}`);
    groups = await client.call<GroupView[]>("GET", "/api/groups");
    expect(groups.find((g) => g.id === website.id)!.items).toEqual([]);
  });

  it("refuses a save that started from an older revision", async () => {
    const doc = await client.call<WorkspaceItem>("POST", `/api/groups/${billing.id}/items`, {
      kind: "page",
      name: "Draft",
    });
    const blocks = [{ type: "paragraph", content: "Hello" }];
    const saved = await client.call<WorkspaceItem>("PUT", `/api/items/${doc.id}/content`, {
      revision: 1,
      content: { markdown: "Hello", blocks },
    });
    expect(saved.revision).toBe(2);
    // The blocks come back as they were saved, each now with an id of its own.
    expect(saved.content).toMatchObject({ markdown: "Hello", blocks: [{ type: "paragraph", content: "Hello" }] });
    await expect(
      client.call("PUT", `/api/items/${doc.id}/content`, { revision: 1, content: { markdown: "Old", blocks: null } }),
    ).rejects.toMatchObject({ status: 409 });
    await client.call("DELETE", `/api/items/${doc.id}`);
  });

  it("tells the dashboard at once which item changed, with its sidebar entry and without its content", async () => {
    const doc = await client.call<WorkspaceItem>("POST", `/api/groups/${billing.id}/items`, {
      kind: "page",
      name: "Watched",
    });
    const socket = new WebSocket(client.daemon.url.replace("http", "ws") + "/api/stream", {
      headers: { authorization: `Bearer ${client.daemon.token}`, host: new URL(client.daemon.url).host },
    });
    const heard: Record<string, unknown>[] = [];
    const seen = new Promise<Record<string, unknown>>((resolve) =>
      socket.on("message", (data) => {
        const message = JSON.parse(data.toString());
        heard.push(message);
        if (message.type === "itemChanged" && message.id === doc.id) resolve(message);
      }),
    );
    await new Promise((resolve) => socket.on("open", resolve));
    const mcp = await Mcp.of(alice);
    await mcp.call("append_to_page", { page: doc.id, markdown: "From alice" });
    const news = await seen;
    await new Promise((resolve) => setTimeout(resolve, 200));
    socket.close();
    // Only which item, its new revision and its entry in the sidebar: a dashboard that has it open reads it again,
    // so a large page is not sent to every dashboard of the workspace.
    const now = await client.call<WorkspaceItem>("GET", `/api/items/${doc.id}`);
    expect(news).toMatchObject({ type: "itemChanged", groupId: billing.id, id: doc.id, revision: now.revision });
    expect(news.entry).toMatchObject({ id: doc.id, name: "Watched", updatedAt: now.updatedAt, updatedBy: "alice" });
    expect(JSON.stringify(news)).not.toContain("From alice");
    // The whole list of the workspace's items is not sent again for a save (scaling study, step 2).
    expect(heard.filter((message) => message.type === "groups")).toEqual([]);
    expect(now).toMatchObject({ updatedBy: "alice", content: { markdown: "From alice" } });
    await client.call("DELETE", `/api/items/${doc.id}`);
  });
});

describe("the workspace connector", () => {
  it("is given to every agent in a workspace and to no agent outside one", async () => {
    for (const agent of [alice, bob, carol]) {
      const servers = await connectorsSeenBy(agent.id);
      expect(servers.map((s) => s.name)).toContain(WORKSPACE_CONNECTOR);
    }
    expect((await connectorsSeenBy(loner.id)).map((s) => s.name)).not.toContain(WORKSPACE_CONNECTOR);
  });

  it("speaks MCP and lists its tools", async () => {
    const mcp = await Mcp.of(alice);
    const init = await mcp.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    expect(init).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: WORKSPACE_CONNECTOR } });
    const notified = await mcp.raw({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(notified.status).toBe(202);
    const { tools } = await mcp.rpc("tools/list");
    expect(tools.map((t: { name: string }) => t.name)).toEqual(
      expect.arrayContaining(["list_items", "read_page", "edit_page", "read_table", "add_records", "update_records", "delete_records", "delete_item"]),
    );
    expect(tools.map((t: { name: string }) => t.name)).toContain("delete_item");
  });

  it("lets agents in one workspace share a document, and keeps it from everyone else", async () => {
    const a = await Mcp.of(alice);
    const b = await Mcp.of(bob);
    const c = await Mcp.of(carol);
    const made = await a.call("create_page", { name: "Invoices", markdown: "# Invoices\n\n- March: unpaid" });

    expect((await b.call("list_items")).map((i: { name: string }) => i.name)).toContain("Invoices");
    const read = await b.call("read_page", { page: "Invoices" });
    expect(read).toMatchObject({ id: made.id, revision: 1, markdown: "# Invoices\n\n- March: unpaid" });

    await b.call("edit_page", { page: made.id, find: "unpaid", replace: "paid" });
    expect((await a.call("read_page", { page: made.id })).markdown).toBe("# Invoices\n\n- March: paid");

    // Carol is in another workspace: the document does not exist for her.
    expect((await c.call("list_items")).map((i: { name: string }) => i.name)).not.toContain("Invoices");
    expect(await c.call("read_page", { page: made.id })).toHaveProperty("error");
    expect(await c.call("write_page", { page: made.id, markdown: "taken" })).toHaveProperty("error");
    expect((await a.call("read_page", { page: made.id })).markdown).toBe("# Invoices\n\n- March: paid");

    const item = await client.call<WorkspaceItem>("GET", `/api/items/${made.id}`);
    expect(item.updatedBy).toBe("bob");
  });

  it("refuses a request without the agent's own secret, and an agent in no workspace", async () => {
    const a = await Mcp.of(alice);
    const ping = { jsonrpc: "2.0", id: 1, method: "tools/list" };
    expect((await a.raw(ping, "Bearer wrong")).status).toBe(401);
    expect((await a.raw(ping, "")).status).toBe(401);
    // Bob's secret is not Alice's.
    const b = await Mcp.of(bob);
    expect((await a.raw(ping, b.authorization)).status).toBe(401);
    // The loner presents its own secret at its own address, and is still refused.
    const session = await client.newSession(loner.id);
    const secret = await client.ask(loner.id, session.id, "env CATERVAS_AGENT_SECRET");
    const lonerUrl = a.url.replace(alice.id, loner.id);
    expect((await new Mcp(lonerUrl, `Bearer ${secret}`).raw(ping)).status).toBe(404);
  });

  it("refuses a stale write and a passage that is not there or not unique", async () => {
    const a = await Mcp.of(alice);
    const made = await a.call("create_page", { name: "Rules", markdown: "one two two" });
    await a.call("write_page", { page: made.id, markdown: "one two two three", revision: 1 });
    expect((await a.call("write_page", { page: made.id, markdown: "lost", revision: 1 })).error).toMatch(/changed by alice/);
    expect((await a.call("edit_page", { page: made.id, find: "two", replace: "2" })).error).toMatch(/more than once/);
    expect((await a.call("edit_page", { page: made.id, find: "nine", replace: "9" })).error).toMatch(/not in/);
  });

  it("keeps what Markdown cannot hold, such as a coloured word, in the parts an agent did not change", async () => {
    // Until 2026-11-18 an agent's change threw the editor's blocks away, and with them every colour.
    const doc = await client.call<WorkspaceItem>("POST", `/api/groups/${billing.id}/items`, { kind: "page", name: "Styled" });
    const red = { id: "b1", type: "paragraph", props: { textColor: "red" }, content: [{ type: "text", text: "Red word", styles: { textColor: "red" } }] };
    await client.call("PUT", `/api/items/${doc.id}/content`, {
      revision: 1,
      content: { markdown: "Red word", blocks: [red, { id: "b2", type: "paragraph", content: [{ type: "text", text: "Plain", styles: {} }] }] },
    });
    const a = await Mcp.of(alice);
    await a.call("edit_page", { page: doc.id, find: "Plain", replace: "Plainer" });
    await a.call("append_to_page", { page: doc.id, markdown: "More" });
    const after = (await client.call<WorkspaceItem>("GET", `/api/items/${doc.id}`)).content as PageContent;
    expect(after.markdown).toBe("Red word\n\nPlainer\n\nMore");
    const blocks = after.blocks as { id: string; props?: Record<string, unknown>; content: { text: string; styles: Record<string, unknown> }[] }[];
    expect(blocks[0]).toMatchObject({ id: "b1", props: { textColor: "red" }, content: [{ text: "Red word", styles: { textColor: "red" } }] });
    expect(blocks.map((block) => block.content[0]!.text)).toEqual(["Red word", "Plainer", "More"]);
  });
});

describe("spreadsheets through the workspace connector", () => {
  it("are made with typed fields, filled with records, read back and changed by another agent", async () => {
    const a = await Mcp.of(alice);
    const made = await a.call("create_spreadsheet", {
      name: "Budget",
      fields: [
        { name: "Item" },
        { name: "Cost", type: "number" },
        { name: "Paid", type: "checkbox" },
        { name: "Kind", type: "singleSelect", choices: ["Office", "Travel"] },
        { name: "Due", type: "date" },
      ],
    });
    const added = await a.call("add_records", {
      item: made.id,
      records: [
        { Item: "Paper", Cost: "12", Paid: true, Kind: "Office", Due: "2026-11-20" },
        { Item: "Train", Cost: 30.5, Kind: "Travel" },
        { Item: "Hotel", Cost: 90, Kind: "Lodging" },
      ],
    });
    expect(added.ids).toHaveLength(3);

    // Another agent in the workspace reads the same table, with numbers turned into numbers
    // and a choice that did not exist added to the field.
    const b = await Mcp.of(bob);
    const read = await b.call("read_table", { item: "Budget" });
    expect(read.table).toBe("Table 1");
    expect(read.total).toBe(3);
    expect(read.fields.map((field: { name: string }) => field.name)).toEqual(["Item", "Cost", "Paid", "Kind", "Due"]);
    expect(read.fields[3].choices).toEqual(["Office", "Travel", "Lodging"]);
    expect(read.records[0]).toEqual({ id: added.ids[0], fields: { Item: "Paper", Cost: 12, Paid: true, Kind: "Office", Due: "2026-11-20" } });

    await b.call("update_records", { item: made.id, records: [{ id: added.ids[1], fields: { Paid: "yes", Cost: null } }] });
    const after = await a.call("read_table", { item: made.id });
    expect(after.records[1].fields).toEqual({ Item: "Train", Paid: true, Kind: "Travel" });

    // A value that does not fit its field is refused, and says why.
    expect((await a.call("add_records", { item: made.id, records: [{ Cost: "lots" }] })).error).toMatch(/not a number/);
    expect((await a.call("add_records", { item: made.id, records: [{ Colour: "red" }] })).error).toMatch(/no field called "Colour"/);

    expect(await a.call("delete_records", { item: made.id, ids: [added.ids[2]] })).toMatchObject({ deleted: 1 });
    expect((await a.call("read_table", { item: made.id })).total).toBe(2);

    // The dashboard gets the same tables, credited to the agent that changed them last.
    const item = await client.call<WorkspaceItem>("GET", `/api/items/${made.id}`);
    expect((item.content as TableBook).tables[0]!.records).toHaveLength(2);
    expect(item.updatedBy).toBe("alice");

    expect(await (await Mcp.of(carol)).call("read_table", { item: made.id })).toHaveProperty("error");
  });

  it("adds and changes fields, carrying values over to a new type, and adds tables", async () => {
    const a = await Mcp.of(alice);
    const made = await a.call("create_spreadsheet", { name: "Scratch", tables: ["Tasks", "People"] });
    const first = await a.call("read_table", { item: made.id });
    // A spreadsheet made without fields starts as one made in the dashboard does.
    expect(first.tables).toEqual(["Tasks", "People"]);
    expect(first.fields.map((field: { name: string }) => field.name)).toEqual(["Name", "Notes", "Status"]);
    expect(first.total).toBe(3);

    await a.call("add_field", { item: made.id, name: "Hours" });
    const ids = first.records.map((record: { id: string }) => record.id);
    await a.call("update_records", { item: made.id, records: [{ id: ids[0], fields: { Hours: "4" } }, { id: ids[1], fields: { Hours: "soon" } }] });
    await a.call("change_field", { item: made.id, field: "Hours", type: "number", name: "Hours spent" });
    const changed = await a.call("read_table", { item: made.id });
    expect(changed.fields[3]).toMatchObject({ name: "Hours spent", type: "number" });
    expect(changed.records[0].fields["Hours spent"]).toBe(4);
    expect(changed.records[1].fields["Hours spent"]).toBeUndefined();

    await a.call("change_field", { item: made.id, field: "Status", choices: ["Todo", "Blocked", "Done"] });
    expect((await a.call("read_table", { item: made.id })).fields[2].choices).toEqual(["Todo", "Blocked", "Done"]);
    expect((await a.call("add_field", { item: made.id, name: "notes" })).error).toMatch(/already has a field/);

    await a.call("add_table", { item: made.id, name: "Ideas" });
    const ideas = await a.call("read_table", { item: made.id, table: "Ideas" });
    expect(ideas).toMatchObject({ table: "Ideas", tables: ["Tasks", "People", "Ideas"], total: 0 });
    expect((await a.call("read_table", { item: made.id, table: "Nope" })).error).toMatch(/no table called "Nope"/);
  });

  it("refuses a spreadsheet the dashboard sends that is not made of tables", async () => {
    const made = await client.call<WorkspaceItem>("POST", `/api/groups/${billing.id}/items`, { kind: "spreadsheet", name: "Checked" });
    await expect(
      client.call("PUT", `/api/items/${made.id}/content`, { content: { sheets: {} }, revision: made.revision }),
    ).rejects.toMatchObject({ status: 400 });
    const book = made.content as TableBook;
    expect(book.kind).toBe("tables");
    const saved = await client.call<WorkspaceItem>("PUT", `/api/items/${made.id}/content`, { content: book, revision: made.revision });
    expect(saved.revision).toBe(made.revision + 1);
  });

  it("says what to change when a spreadsheet the dashboard sends has a choice with no name", async () => {
    const made = await client.call<WorkspaceItem>("POST", `/api/groups/${billing.id}/items`, { kind: "spreadsheet", name: "Named" });
    const book = structuredClone(made.content as TableBook);
    book.tables[0]!.fields[2]!.choices![0]!.name = "";
    await expect(
      client.call("PUT", `/api/items/${made.id}/content`, { content: book, revision: made.revision }),
    ).rejects.toMatchObject({ status: 400, message: 'A choice of "Status" in "Table 1" has no name. Give it one.' });
  });
});

describe("the name of the workspace connector", () => {
  it("cannot be taken by a connector of the owner's", async () => {
    await expect(
      client.call("POST", "/api/connectors", { kind: "http", name: WORKSPACE_CONNECTOR, url: "http://127.0.0.1:1/mcp" }),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("deleting a workspace", () => {
  it("deletes its documents and spreadsheets with it", async () => {
    const empty = await client.call<GroupView>("POST", "/api/groups", { name: "short-lived" });
    const doc = await client.call<WorkspaceItem>("POST", `/api/groups/${empty.id}/items`, { kind: "spreadsheet", name: "Gone" });
    await client.call("DELETE", `/api/groups/${empty.id}`);
    await expect(client.call("GET", `/api/items/${doc.id}`)).rejects.toMatchObject({ status: 404 });
  });
});
