import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ActivityPage } from "@catervas/core";
import { startDaemon, type GroupView } from "../src/index.js";
import { Client, tempHome } from "./helpers.js";

/*
 * Card kcard_0ccf1ad774: each workspace keeps a record of what its agents did, and as which account, so that a person
 * can see, and show a client, that the workspace's agent worked only with this workspace's own things.
 */
let client: Client;

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

describe("the record of what a workspace's agents did", () => {
  it("notes the pages and cards an agent changed, the services it used and its pushes, and leaves reads out", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "Record" });
    const other = await client.call<GroupView>("POST", "/api/groups", { name: "Elsewhere" });
    const ada = await client.createAgent({ name: "Ada", groupId: group.id, approvals: "auto-all" });
    const session = await client.newSession(ada.id);
    const steps = [
      { tool: "create_board_card", args: { title: "Write the newsletter" } },
      { tool: "move_board_card", args: { card: "Write the newsletter", column: "Doing" } },
      { tool: "create_page", args: { name: "Launch plan", markdown: "# Launch plan" } },
      { tool: "read_task_board", args: {} },
      { title: "mcp__notion__notion-create-pages", kind: "other" },
      { title: "git push origin main", kind: "execute" },
    ];
    await client.ask(ada.id, session.id, `steps ${JSON.stringify(steps)}`);
    const record = await client.call<ActivityPage>("GET", `/api/groups/${group.id}/activity`);
    // The order is left out. Catervas notes a page it made at once, but a tool's end only when the harness reports it,
    // so on a slow computer the move of the card can arrive after the page made by the next step. GitHub's run failed
    // this way on 6 December 2026.
    const said = record.entries.map((entry) => entry.what).sort();
    expect(said).toEqual([
      'Made the card "Write the newsletter"',
      'Moved the card "Write the newsletter" to Doing',
      'Made the page "Launch plan"',
      "Used notion: notion create pages",
      "Pushed commits to GitHub",
    ].sort());
    expect(record.entries.every((entry) => entry.agent.id === ada.id && entry.sessionId === session.id)).toBe(true);
    expect(record.entries.find((entry) => entry.kind === "item")?.itemId).toBeTruthy();
    expect(record.entries.find((entry) => entry.kind === "service")?.service).toBe("notion");
    expect(record.entries.find((entry) => entry.kind === "github")).toMatchObject({ service: "GitHub", account: null });
    // Another workspace's record holds none of it.
    expect((await client.call<ActivityPage>("GET", `/api/groups/${other.id}/activity`)).entries).toEqual([]);
    // Pages of the record go back through older entries.
    const first = record.entries.at(-1)!;
    expect((await client.call<ActivityPage>("GET", `/api/groups/${group.id}/activity?before=${first.id}`)).entries).toEqual([]);
  });
});
