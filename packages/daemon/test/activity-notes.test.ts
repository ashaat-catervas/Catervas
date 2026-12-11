import { describe, expect, it } from "vitest";
import type { AgentEvent, StoredEvent } from "@catervas/core";
import { ActivityNotes } from "../src/activity-notes.js";

/*
 * The reading of an agent's events for the workspace's record, which the daemon and the cloud's agent objects share
 * (cards kcard_0ccf1ad774 and kcard_d62c7a2659).
 */
let seq = 0;
const stored = (event: AgentEvent): StoredEvent => ({ seq: ++seq, sessionId: "ses_1", ts: Date.now(), event });

describe("the reading of an agent's events for the workspace's record", () => {
  it("notes an outside service's tool at its end, with the name and input from its start, and names the connector for its account", () => {
    const notes = new ActivityNotes();
    expect(notes.read(stored({ type: "tool.call", id: "c1", name: "mcp__notion__create-pages", kind: "other", input: { title: "x" } }))).toBeNull();
    expect(notes.read(stored({ type: "tool.update", id: "c1", status: "ok" }))).toEqual({
      kind: "service",
      what: "Used notion: create pages",
      service: "notion",
      connector: "notion",
    });
  });

  it("leaves out failed calls and Catervas's tools that only read, and keeps Goose's titled names", () => {
    const notes = new ActivityNotes();
    notes.read(stored({ type: "tool.call", id: "c1", name: "mcp__notion__create-pages", kind: "other", input: {} }));
    expect(notes.read(stored({ type: "tool.update", id: "c1", status: "failed" }))).toBeNull();
    notes.read(stored({ type: "tool.call", id: "c2", name: "mcp__catervas-workspace__read_page", kind: "other", input: { page: "x" } }));
    expect(notes.read(stored({ type: "tool.update", id: "c2", status: "ok" }))).toBeNull();
    notes.read(stored({ type: "tool.call", id: "c3", name: "catervas-workspace: move board card", kind: "other", input: { card: "Fix it", column: "Done" } }));
    expect(notes.read(stored({ type: "tool.update", id: "c3", status: "ok" }))).toEqual({ kind: "card", what: 'Moved the card "Fix it" to Done' });
  });

  it("notes a page the agent changed with the version before the change", () => {
    const notes = new ActivityNotes();
    expect(
      notes.read(stored({ type: "item.changed", itemId: "itm_1", groupId: "grp_1", kind: "page", name: "Plan", made: false, versionBefore: 3 } as AgentEvent)),
    ).toEqual({ kind: "item", what: 'Changed the page "Plan"', itemId: "itm_1", versionBefore: 3 });
  });

  it("reads a call's start from the kept events when it is not in memory, as after a cloud agent's object was put away", () => {
    const notes = new ActivityNotes((callId) => (callId === "c9" ? { name: "mcp__catervas-workspace__create_board_card", input: { title: "Ship" } } : null));
    expect(notes.read(stored({ type: "tool.update", id: "c9", status: "ok" }))).toEqual({ kind: "card", what: 'Made the card "Ship"' });
  });
});
