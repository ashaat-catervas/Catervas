import { describe, expect, it } from "vitest";
import { EVERYTHING_OFFERED } from "@catervas/core";
import { startReads } from "../src/hostOffers";
import { anyLost, mergeGroups, streamsToChange } from "../src/workspaceStreams";

// Fault D6 of the cloud test on staging, 2026-11-21: the cloud dashboard opened no live connection, so another
// person's change showed only after a reload, and a lost connection said nothing.
describe("one live connection for each workspace", () => {
  it("keeps the other workspaces when one workspace's connection sends its own", () => {
    const held = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
    expect(mergeGroups(held, [{ id: "b", name: "B renamed" }])).toEqual([{ id: "a", name: "A" }, { id: "b", name: "B renamed" }]);
    expect(mergeGroups(held, [{ id: "c", name: "C" }]).map((group) => group.id)).toEqual(["a", "b", "c"]);
  });

  it("opens a connection for a workspace joined and closes the one of a workspace left", () => {
    expect(streamsToChange(["a", "b"], ["b", "c"])).toEqual({ toOpen: ["c"], toClose: ["a"] });
    expect(streamsToChange([], [])).toEqual({ toOpen: [], toClose: [] });
  });

  it("says the connection is lost only while a try of its own fails", () => {
    expect(anyLost([{ failing: false }, { failing: false }])).toBe(false);
    expect(anyLost([{ failing: false }, { failing: true }])).toBe(true);
    expect(anyLost([])).toBe(false);
  });

  it("is offered by no Catervas on a person's own computer, which has its one connection", () => {
    expect(EVERYTHING_OFFERED).toMatchObject({ live: true, workspaceLive: false });
    // Catching up after a lost connection asks only for what the host offers.
    expect(startReads({ ...EVERYTHING_OFFERED, shelf: false, ecosystems: false, discord: false })["/api/discord"]).toBe(false);
  });
});
