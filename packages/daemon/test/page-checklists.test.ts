import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView, type WorkspaceItem } from "../src/index.js";
import type { PageBlock } from "../src/page-markdown.js";
import { Client, tempHome } from "./helpers.js";

/**
 * Checklists on pages (2 December 2026). An agent writes one in Markdown, the person ticks items in the editor,
 * and the agent reads the ticks back and ticks items itself with edit_page.
 */

class Mcp {
  private next = 1;
  constructor(
    private url: string,
    private authorization: string,
  ) {}

  static async of(client: Client, agent: AgentView): Promise<Mcp> {
    const session = await client.newSession(agent.id);
    const servers = JSON.parse(await client.ask(agent.id, session.id, "connectors")) as { name: string; url: string; headers: { name: string; value: string }[] }[];
    const server = servers.find((each) => each.name === WORKSPACE_CONNECTOR)!;
    return new Mcp(server.url, server.headers.find((h) => h.name === "Authorization")!.value);
  }

  /** Call a tool; a refusal comes back as `{ error }`. */
  async call(name: string, args: Record<string, unknown> = {}): Promise<any> {
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", authorization: this.authorization },
      body: JSON.stringify({ jsonrpc: "2.0", id: this.next++, method: "tools/call", params: { name, arguments: args } }),
    });
    const body = await response.json();
    if (body.error) throw new Error(body.error.message);
    const text = body.result.content[0].text as string;
    return body.result.isError ? { error: text } : JSON.parse(text);
  }
}

let client: Client;
let group: GroupView;
let mcp: Mcp;

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
  group = await client.call<GroupView>("POST", "/api/groups", { name: "checklists" });
  mcp = await Mcp.of(client, await client.createAgent({ name: "ada", groupId: group.id, approvals: "auto-all" }));
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

const markdownOf = async (page: string) => ((await mcp.call("read_page", { page })) as { markdown: string }).markdown;
const item = (id: string) => client.call<WorkspaceItem & { revision: number }>("GET", `/api/items/${id}`);
/** Each checklist item in a page's blocks, inner ones included, with its words and whether it is ticked. */
const ticks = (blocks: PageBlock[]): [string, boolean][] =>
  blocks.flatMap((block) => [
    ...(block.type === "checkListItem"
      ? [[(block.content as { text?: string }[]).map((run) => run.text ?? "").join(""), block.props?.checked === true] as [string, boolean]]
      : []),
    ...ticks(block.children ?? []),
  ]);

describe("checklists on pages", () => {
  let page: { id: string };

  it("an agent writes a checklist, and the editor gets one checklist item for each line, ticked or not", async () => {
    page = await mcp.call("create_page", {
      name: "Launch list",
      emoji: "✅",
      markdown: "## Before launch\n\n- [ ] Write the guide\n- [x] Pick the name\n- [ ] Test on a phone\n  - [ ] Android\n  - [ ] iPhone",
    });
    expect(page).not.toHaveProperty("error");
    const blocks = ((await item(page.id)).content as { blocks: PageBlock[] }).blocks;
    expect(ticks(blocks)).toEqual([
      ["Write the guide", false],
      ["Pick the name", true],
      ["Test on a phone", false],
      ["Android", false],
      ["iPhone", false],
    ]);
  });

  it("the person ticks an item in the editor, and the agent reads it as ticked", async () => {
    const saved = await item(page.id);
    const blocks = (saved.content as { blocks: PageBlock[] }).blocks.map(function tick(block): PageBlock {
      const children = (block.children ?? []).map(tick);
      const words = Array.isArray(block.content) ? (block.content as { text?: string }[]).map((run) => run.text ?? "").join("") : "";
      return block.type === "checkListItem" && words === "Android" ? { ...block, props: { ...block.props, checked: true }, children } : { ...block, children };
    });
    await client.call("PUT", `/api/items/${page.id}/content`, { content: { markdown: "ignored", blocks }, revision: saved.revision });
    expect(await markdownOf("Launch list")).toBe(
      "## Before launch\n\n- [ ] Write the guide\n- [x] Pick the name\n- [ ] Test on a phone\n  - [x] Android\n  - [ ] iPhone",
    );
  });

  it("the agent ticks an item with edit_page and takes a tick away the same way", async () => {
    expect(await mcp.call("edit_page", { page: "Launch list", find: "- [ ] Write the guide", replace: "- [x] Write the guide" })).not.toHaveProperty("error");
    expect(await mcp.call("edit_page", { page: "Launch list", find: "- [x] Pick the name", replace: "- [ ] Pick the name" })).not.toHaveProperty("error");
    const blocks = ((await item(page.id)).content as { blocks: PageBlock[] }).blocks;
    expect(ticks(blocks)).toEqual([
      ["Write the guide", true],
      ["Pick the name", false],
      ["Test on a phone", false],
      ["Android", true],
      ["iPhone", false],
    ]);
  });

  it("the agent adds more items to the end with append_to_page", async () => {
    expect(await mcp.call("append_to_page", { page: "Launch list", markdown: "- [ ] Tell the customers" })).not.toHaveProperty("error");
    expect(ticks(((await item(page.id)).content as { blocks: PageBlock[] }).blocks).at(-1)).toEqual(["Tell the customers", false]);
  });

  it("the page tools tell agents how to write and tick a checklist", async () => {
    const response = await fetch((mcp as unknown as { url: string }).url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", authorization: (mcp as unknown as { authorization: string }).authorization },
      body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "tools/list" }),
    });
    const tools = ((await response.json()).result.tools as { name: string; description: string }[]).filter((tool) =>
      ["create_page", "write_page", "edit_page", "append_to_page"].includes(tool.name),
    );
    expect(tools).toHaveLength(4);
    for (const tool of tools) expect(tool.description, tool.name).toContain("- [ ]");
    expect(tools.find((tool) => tool.name === "edit_page")!.description).toContain("- [x]");
  });
});
