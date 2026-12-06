import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView } from "../src/index.js";
import { Client, tempHome } from "./helpers.js";

/*
 * What an agent made or changed, shown in the chat. The owner asked on 2026-11-26 that a page, spreadsheet, slides
 * or creative an agent makes or changes be shown in the conversation with a button that opens it. The workspace
 * connector notes each one in the conversation the call came from, once the call has succeeded.
 */

let client: Client;
let counter = 0;

async function workspace(): Promise<{ group: GroupView; ada: AgentView }> {
  const n = ++counter;
  const group = await client.call<GroupView>("POST", "/api/groups", { name: `Changes ${n}` });
  const ada = await client.createAgent({ name: `Ada${n}`, groupId: group.id, approvals: "auto-all" });
  return { group, ada };
}

/** The workspace connector of an agent, called from one of its conversations (or from none), as its harness would. */
async function toolsIn(agent: AgentView, withConversation = true) {
  const session = await client.newSession(agent.id);
  const servers: { name: string; url: string; headers: { name: string; value: string }[] }[] = JSON.parse(
    await client.ask(agent.id, session.id, "connectors"),
  );
  const server = servers.find((each) => each.name === WORKSPACE_CONNECTOR)!;
  const authorization = server.headers.find((h) => h.name === "Authorization")!.value;
  let next = 1;
  const call = async (name: string, args: Record<string, unknown>): Promise<any> => {
    const response = await fetch(server.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization,
        ...(withConversation && { "x-catervas-conversation": session.id }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: next++, method: "tools/call", params: { name, arguments: args } }),
    });
    const result = (await response.json()).result;
    const text = result.content[0].text as string;
    return result.isError ? { error: text } : JSON.parse(text);
  };
  return { call, session: session.id };
}

async function changes(agentId: string) {
  return (await client.events(agentId))
    .filter((stored) => stored.event.type === "item.changed")
    .map((stored) => ({ sessionId: stored.sessionId, event: stored.event }));
}

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("a page, spreadsheet or design an agent makes or changes", () => {
  it("is noted in the conversation the call came from, with its name and kind as they were", async () => {
    const { group, ada } = await workspace();
    const { call, session } = await toolsIn(ada);
    const page = await call("create_page", { name: "Launch notes", markdown: "First draft." });
    await call("append_to_page", { page: "Launch notes", markdown: "More." });
    const sheet = await call("create_spreadsheet", { name: "Prices", fields: [{ name: "Plan", type: "text" }] });
    await call("add_records", { item: "Prices", records: [{ Plan: "Team" }] });
    const deck = await call("create_design", { as: "slides", name: "Launch deck" });
    await call("rename_item", { item: page.id, name: "Launch plan" });
    // A change to a page that was there names the page's version just before it (card kcard_401b4c21ac).
    expect(await changes(ada.id)).toEqual([
      { sessionId: session, event: { type: "item.changed", groupId: group.id, itemId: page.id, name: "Launch notes", kind: "page", made: true } },
      { sessionId: session, event: { type: "item.changed", groupId: group.id, itemId: page.id, name: "Launch notes", kind: "page", made: false, versionBefore: 1 } },
      { sessionId: session, event: { type: "item.changed", groupId: group.id, itemId: sheet.id, name: "Prices", kind: "spreadsheet", made: true } },
      { sessionId: session, event: { type: "item.changed", groupId: group.id, itemId: sheet.id, name: "Prices", kind: "spreadsheet", made: false } },
      { sessionId: session, event: { type: "item.changed", groupId: group.id, itemId: deck.id, name: "Launch deck", kind: "slides", made: true } },
      { sessionId: session, event: { type: "item.changed", groupId: group.id, itemId: page.id, name: "Launch plan", kind: "page", made: false, versionBefore: 2 } },
    ]);
  });

  it("is not noted for reading, for deleting, or for a call that failed", async () => {
    const { ada } = await workspace();
    const { call } = await toolsIn(ada);
    const page = await call("create_page", { name: "Scratch" });
    await call("read_page", { page: page.id });
    await call("list_items", {});
    expect((await call("edit_page", { page: page.id, find: "not there", replace: "x" })).error).toBeDefined();
    await call("delete_item", { item: page.id });
    expect((await changes(ada.id)).map((each) => each.event)).toEqual([expect.objectContaining({ itemId: page.id, made: true })]);
  });

  it("is not noted where Catervas cannot tell which conversation the call came from, and the tool still works", async () => {
    const { ada } = await workspace();
    const { call } = await toolsIn(ada, false);
    const page = await call("create_page", { name: "Quiet" });
    expect(page.id).toMatch(/^page_/);
    expect(await changes(ada.id)).toEqual([]);
  });
});

describe("a tool whose input the harness gives only after the call began", () => {
  it("keeps each new input once, so that the chat can tell which Notion page the call changed", async () => {
    const { ada } = await workspace();
    const session = await client.newSession(ada.id);
    expect(await client.ask(ada.id, session.id, "late-input 1a2b3c4d-5e6f-4071-8293-a4b5c6d7e8f9")).toBe("changed it");
    const updates = (await client.events(ada.id)).flatMap((stored) => (stored.event.type === "tool.update" ? [stored.event] : []));
    expect(updates.filter((each) => each.input !== undefined)).toEqual([
      expect.objectContaining({ status: "running", input: { data: { command: "replace_content" } } }),
      expect.objectContaining({ status: "ok", input: { data: { page_id: "1a2b3c4d-5e6f-4071-8293-a4b5c6d7e8f9", command: "replace_content" } } }),
    ]);
  });
});
