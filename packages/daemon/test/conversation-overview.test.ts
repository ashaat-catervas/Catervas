import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ConversationOverview } from "@catervas/core";
import { startDaemon, type GroupView } from "../src/index.js";
import { Client, tempHome } from "./helpers.js";

/*
 * The panel beside the chat (owner, 2026-11-26) shows what a conversation made and used over all of it, while the
 * chat holds only its latest turns. Catervas works that out over the whole conversation.
 */

let client: Client;

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("the overview of a conversation", () => {
  it("covers every turn, and reads the answers of Notion's writing tools for the pages they name", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "Overview" });
    const ada = await client.createAgent({ name: "Ada", groupId: group.id, approvals: "auto-all" });
    const session = await client.newSession(ada.id);
    const notion = JSON.stringify({ pages: [{ url: "https://www.notion.so/Call-notes-2a9b3c4d5e6f4a1b8c2d3e4f5a6b7c8d" }] });
    const steps = (list: unknown[]) => client.ask(ada.id, session.id, `steps ${JSON.stringify(list)}`);
    expect(await steps([{ tool: "create_page", args: { name: "Follow-up" } }, { title: "Web search", kind: "fetch" }])).toBe("done");
    // Many later turns, more than the chat loads when the conversation opens.
    for (let turn = 0; turn < 12; turn += 1) await steps([{ title: `Read file-${turn}.md`, kind: "read" }]);
    expect(await steps([{ title: "mcp__notion__notion-create-pages", kind: "other", output: notion }, { title: "Load skill: follow-up", kind: "other" }])).toBe("done");
    const overview = await client.call<ConversationOverview>("GET", `/api/agents/${ada.id}/sessions/${session.id}/overview`);
    expect(overview.outputs.map((each) => (each.kind === "item" ? each.name : each.kind === "outside" ? each.link.title : each.name))).toEqual([
      "Call notes",
      "Follow-up",
    ]);
    expect(overview).toMatchObject({ searches: 1, skills: ["follow-up"], connectors: ["notion"] });
    const history = await client.call<{ more: boolean }>("GET", `/api/agents/${ada.id}/sessions/${session.id}/history`);
    expect(history.more).toBe(true);
  });
});
