import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type FolderSummary, type GroupView, type WorkspaceItem } from "../src/index.js";
import { Client, tempHome } from "./helpers.js";

let client: Client;
let research: GroupView;
let other: GroupView;
/** In the research workspace. */
let ada: AgentView;
/** In the other workspace. */
let ben: AgentView;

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
      headers: { "content-type": "application/json", accept: "application/json", authorization: this.authorization },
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

const groupOf = async (id: string) => (await client.call<GroupView[]>("GET", "/api/groups")).find((g) => g.id === id)!;
const folder = (groupId: string, name: string, parentId: string | null = null) =>
  client.call<FolderSummary>("POST", `/api/groups/${groupId}/folders`, { name, parentId });

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
  research = await client.call<GroupView>("POST", "/api/groups", { name: "research" });
  other = await client.call<GroupView>("POST", "/api/groups", { name: "other" });
  ada = await client.createAgent({ name: "ada", groupId: research.id });
  ben = await client.createAgent({ name: "ben", groupId: other.id });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("folders in the dashboard", () => {
  it("are made inside each other, listed with their paths, and hold spreadsheets but not pages", async () => {
    const reports = await folder(research.id, "Reports");
    const year = await folder(research.id, "2026", reports.id);
    expect(year).toMatchObject({ name: "2026", parentId: reports.id, path: "Reports/2026" });

    const doc = await client.call<WorkspaceItem>("POST", `/api/groups/${research.id}/items`, {
      kind: "spreadsheet",
      name: "Summary",
      folderId: year.id,
    });
    expect(doc.folderId).toBe(year.id);
    // Pages do not go in folders.
    await expect(
      client.call("POST", `/api/groups/${research.id}/items`, { kind: "page", name: "Notes", folderId: year.id }),
    ).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/Pages do not go in folders/) });
    const page = await client.call<WorkspaceItem>("POST", `/api/groups/${research.id}/items`, { kind: "page", name: "Notes" });
    await expect(client.call("PATCH", `/api/items/${page.id}`, { folderId: year.id })).rejects.toMatchObject({ status: 400 });

    const group = await groupOf(research.id);
    expect(group.folders.map((f) => f.path)).toEqual(expect.arrayContaining(["Reports", "Reports/2026"]));
    expect(group.items.find((i) => i.id === doc.id)!.folderId).toBe(year.id);
  });

  it("moves a spreadsheet between folders without changing its revision", async () => {
    const a = await folder(research.id, "Inbox");
    const doc = await client.call<WorkspaceItem>("POST", `/api/groups/${research.id}/items`, { kind: "spreadsheet", name: "Costs" });
    const moved = await client.call<WorkspaceItem>("PATCH", `/api/items/${doc.id}`, { folderId: a.id });
    expect(moved).toMatchObject({ folderId: a.id, revision: doc.revision, name: "Costs" });
    // An editor that had it open can still save on the revision it read.
    await client.call("PUT", `/api/items/${doc.id}/content`, { content: doc.content, revision: doc.revision });
    const top = await client.call<WorkspaceItem>("PATCH", `/api/items/${doc.id}`, { folderId: null });
    expect(top.folderId).toBeNull();
  });

  it("refuses a second folder of the same name beside it, a name with a slash, and a folder inside itself", async () => {
    const parent = await folder(research.id, "Plans");
    await expect(folder(research.id, "plans")).rejects.toMatchObject({ status: 409 });
    await expect(folder(research.id, "a/b")).rejects.toMatchObject({ status: 400 });
    const child = await folder(research.id, "Drafts", parent.id);
    // The same name in another folder is fine.
    await folder(research.id, "Drafts");
    await expect(client.call("PATCH", `/api/folders/${parent.id}`, { parentId: child.id })).rejects.toMatchObject({ status: 400 });
    await expect(client.call("PATCH", `/api/folders/${parent.id}`, { parentId: parent.id })).rejects.toMatchObject({ status: 400 });
    // Moving the child to the top would put it beside the other "Drafts".
    await expect(client.call("PATCH", `/api/folders/${child.id}`, { parentId: null })).rejects.toMatchObject({ status: 409 });
    const renamed = await client.call<FolderSummary>("PATCH", `/api/folders/${child.id}`, { name: "Old drafts", parentId: null });
    expect(renamed).toMatchObject({ path: "Old drafts", parentId: null });
  });

  it("deletes a folder and moves what it held up one level, numbering a folder whose name is taken", async () => {
    const outer = await folder(research.id, "Archive");
    const inner = await folder(research.id, "Archive notes", outer.id);
    const clash = await folder(research.id, "Notes", outer.id);
    await folder(research.id, "Notes");
    const doc = await client.call<WorkspaceItem>("POST", `/api/groups/${research.id}/items`, {
      kind: "spreadsheet",
      name: "Kept",
      folderId: outer.id,
    });
    expect(await client.call("DELETE", `/api/folders/${outer.id}`)).toEqual({ moved: 3 });

    const group = await groupOf(research.id);
    expect(group.folders.find((f) => f.id === outer.id)).toBeUndefined();
    expect(group.folders.find((f) => f.id === inner.id)).toMatchObject({ parentId: null, path: "Archive notes" });
    expect(group.folders.find((f) => f.id === clash.id)).toMatchObject({ parentId: null, name: "Notes (2)" });
    expect(group.items.find((i) => i.id === doc.id)).toMatchObject({ folderId: null });
    expect((await client.call<WorkspaceItem>("GET", `/api/items/${doc.id}`)).name).toBe("Kept");
  });

  it("never lets one workspace's folders hold another's things", async () => {
    const theirs = await folder(other.id, "Theirs");
    await expect(
      client.call("POST", `/api/groups/${research.id}/items`, { kind: "spreadsheet", name: "x", folderId: theirs.id }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(folder(research.id, "Inside theirs", theirs.id)).rejects.toMatchObject({ status: 404 });
    const mine = await client.call<WorkspaceItem>("POST", `/api/groups/${research.id}/items`, { kind: "spreadsheet", name: "Mine" });
    await expect(client.call("PATCH", `/api/items/${mine.id}`, { folderId: theirs.id })).rejects.toMatchObject({ status: 404 });
    const own = await folder(research.id, "Own");
    await expect(client.call("PATCH", `/api/folders/${own.id}`, { parentId: theirs.id })).rejects.toMatchObject({ status: 404 });
  });

  it("are deleted with their workspace", async () => {
    const brief = await client.call<GroupView>("POST", "/api/groups", { name: "brief" });
    const gone = await folder(brief.id, "Gone");
    await client.call("DELETE", `/api/groups/${brief.id}`);
    await expect(client.call("PATCH", `/api/folders/${gone.id}`, { name: "Back" })).rejects.toMatchObject({ status: 404 });
  });
});

describe("folders through the workspace connector", () => {
  it("are offered as tools", async () => {
    const { tools } = await (await Mcp.of(ada)).rpc("tools/list");
    expect(tools.map((t: { name: string }) => t.name)).toEqual(
      expect.arrayContaining(["list_folders", "create_folder", "rename_folder", "move_folder", "delete_folder", "move_item"]),
    );
  });

  it("let an agent make folders by path, make and find a spreadsheet inside one, and move it, but never a page", async () => {
    const mcp = await Mcp.of(ada);
    expect(await mcp.call("create_folder", { name: "Interviews" })).toMatchObject({ path: "Interviews" });
    expect(await mcp.call("create_folder", { name: "March", parent: "Interviews" })).toMatchObject({ path: "Interviews/March" });
    expect(await mcp.call("create_folder", { name: "Empty" })).toMatchObject({ path: "Empty" });

    const made = await mcp.call("create_spreadsheet", { name: "Call with Dana", folder: "Interviews/March" });
    expect(made.folder).toBe("Interviews/March");
    // A page is refused a folder, and move_item points to move_page; a folder path never finds a page.
    expect((await mcp.call("create_page", { name: "Call notes", folder: "Interviews/March" })).error).toMatch(/Pages do not go in folders/);
    const page = await mcp.call("create_page", { name: "Call notes" });
    expect((await mcp.call("move_item", { item: page.id, folder: "Interviews" })).error).toMatch(/pages do not go in folders.*move_page/);
    expect((await mcp.call("read_page", { page: "Interviews/Call notes" })).error).toMatch(/folder path, and pages are not in folders/);

    const listed = (await mcp.call("list_items")) as { id: string; folder: string | null }[];
    expect(Array.isArray(listed)).toBe(true);
    expect(listed.find((i) => i.id === made.id)!.folder).toBe("Interviews/March");
    expect((await mcp.call("list_folders")).map((f: { path: string }) => f.path)).toEqual(
      expect.arrayContaining(["Empty", "Interviews", "Interviews/March"]),
    );

    // A spreadsheet can be named by its folder path and name.
    expect((await mcp.call("read_table", { item: "Interviews/March/Call with Dana" })).fields).toBeDefined();

    expect(await mcp.call("move_item", { item: made.id, folder: "" })).toMatchObject({ folder: null });
    expect(await mcp.call("move_item", { item: made.id, folder: "March" })).toMatchObject({ folder: "Interviews/March" });

    expect(await mcp.call("rename_folder", { folder: "Interviews/March", name: "Spring" })).toMatchObject({ path: "Interviews/Spring" });
    expect(await mcp.call("move_folder", { folder: "Interviews/Spring" })).toMatchObject({ path: "Spring" });
  });

  it("let an agent rename a page or a spreadsheet, named by id or by folder path", async () => {
    const mcp = await Mcp.of(ada);
    await mcp.call("create_folder", { name: "Drafts" });
    const doc = await mcp.call("create_page", { name: "First go", markdown: "# Hello" });
    const sheet = await mcp.call("create_spreadsheet", { name: "Costs", folder: "Drafts" });

    expect(await mcp.call("rename_item", { item: doc.id, name: "Second go" })).toEqual({ id: doc.id, name: "Second go" });
    expect(await mcp.call("rename_item", { item: "Drafts/Costs", name: "Costs 2026" })).toEqual({ id: sheet.id, name: "Costs 2026" });

    // The renamed page keeps its text.
    const read = await mcp.call("read_page", { page: "Second go" });
    expect(read).toMatchObject({ id: doc.id, markdown: "# Hello" });
    const listed = (await mcp.call("list_items")) as { id: string; name: string }[];
    expect(listed.find((i) => i.id === sheet.id)!.name).toBe("Costs 2026");
  });

  it("ask for a path when two folders share a name, and keep everything when a folder is deleted", async () => {
    const mcp = await Mcp.of(ada);
    await mcp.call("create_folder", { name: "Team" });
    await mcp.call("create_folder", { name: "Old", parent: "Team" });
    await mcp.call("create_folder", { name: "Old" });
    expect((await mcp.call("create_spreadsheet", { name: "x", folder: "Old" })).error).toMatch(/give its path/);

    const doc = await mcp.call("create_spreadsheet", { name: "Roster", folder: "Team" });
    const deleted = await mcp.call("delete_folder", { folder: "Team" });
    expect(deleted.message).toMatch(/2 things in it moved up to the top of the workspace/);
    const listed = (await mcp.call("list_items")) as { id: string; folder: string | null }[];
    expect(listed.find((i) => i.id === doc.id)!.folder).toBeNull();
  });

  it("offers the folder path when two spreadsheets share a name", async () => {
    const mcp = await Mcp.of(ada);
    await mcp.call("create_folder", { name: "North" });
    await mcp.call("create_folder", { name: "South" });
    await mcp.call("create_spreadsheet", { name: "Report", folder: "North" });
    const south = await mcp.call("create_spreadsheet", { name: "Report", folder: "South" });
    expect((await mcp.call("read_table", { item: "Report" })).error).toMatch(/"North\/Report".*"South\/Report"/);
    expect(await mcp.call("rename_item", { item: "South/Report", name: "Report" })).toEqual({ id: south.id, name: "Report" });
  });

  it("cannot see or use another workspace's folders", async () => {
    const theirs = await folder(other.id, "Private");
    const mcp = await Mcp.of(ada);
    expect((await mcp.call("create_spreadsheet", { name: "Sneak", folder: theirs.id })).error).toMatch(/no folder/);
    expect((await mcp.call("list_folders")).map((f: { id: string }) => f.id)).not.toContain(theirs.id);
    // Ben, in the other workspace, sees its folders and none of the research workspace's.
    const bens = (await (await Mcp.of(ben)).call("list_folders")).map((f: { path: string }) => f.path);
    expect(bens).toContain("Private");
    expect(bens).not.toContain("Interviews");
  });
});
