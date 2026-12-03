import { describe, expect, it } from "vitest";
import { columnShown, connectedCount, connectedSummary, newPageName, pageChoices } from "../src/connected";
import type { WorkspaceItemSummary } from "../src/workspaceItems";

const page = (id: string, name: string, parentId: string | null = null): WorkspaceItemSummary => ({
  id,
  kind: "page",
  name,
  folderId: null,
  parentId,
  emoji: null,
  position: 0,
  createdAt: 0,
  updatedAt: 0,
  updatedBy: null,
});
const entry = (id: string) => ({ id, name: id, emoji: null, path: id });

describe("the closed Connected line", () => {
  it("says each kind of connection the page has, in the design's words", () => {
    const connections = {
      inside: entry("Board"),
      pagesInside: [entry("a")],
      linksTo: [entry("b"), entry("c"), entry("d")],
      linkedFrom: [entry("e"), entry("f"), entry("g"), entry("h")],
    };
    expect(connectedSummary(connections)).toBe("inside Board · 1 inside · links to 3 · linked from 4");
    expect(connectedCount(connections)).toBe(9);
  });

  it("leaves out what the page does not have, and says so when it has nothing", () => {
    expect(connectedSummary({ inside: null, pagesInside: [], linksTo: [entry("b")], linkedFrom: [] })).toBe("links to 1");
    expect(connectedSummary({ inside: null, pagesInside: [], linksTo: [], linkedFrom: [] })).toBe("not connected to other pages yet");
    expect(connectedCount({ inside: null, pagesInside: [], linksTo: [], linkedFrom: [] })).toBe(0);
  });
});

describe("a column of the Connected area", () => {
  const nine = Array.from({ length: 9 }, (_, index) => index);

  it("shows five entries and then how many more", () => {
    expect(columnShown(nine, false)).toEqual({ shown: [0, 1, 2, 3, 4], more: 4 });
  });

  it("shows them all once opened, and all of a short list without 'more'", () => {
    expect(columnShown(nine, true)).toEqual({ shown: nine, more: 0 });
    expect(columnShown([1, 2, 3, 4, 5], false)).toEqual({ shown: [1, 2, 3, 4, 5], more: 0 });
    expect(columnShown([], false)).toEqual({ shown: [], more: 0 });
  });
});

describe("the pages '@' offers", () => {
  const items = [
    page("board", "Board"),
    page("jobs1", "Jobs", "board"),
    page("team", "Team"),
    page("jobs2", "Jobs", "team"),
    page("job-board", "Old jobs"),
    page("here", "Notes on jobs"),
    { ...page("sheet", "Jobs sheet"), kind: "spreadsheet" as const },
  ];

  it("gives pages whose names hold what was typed, in any case, those that begin with it first, with the path under each", () => {
    const found = pageChoices(items, "jo", "here");
    expect(found.map((choice) => [choice.page.id, choice.where])).toEqual([
      ["jobs1", "Board"],
      ["jobs2", "Team"],
      ["job-board", "Top level"],
    ]);
  });

  it("matches every word typed, leaves out the page being written in and anything that is not a page", () => {
    expect(pageChoices(items, "jobs old", null).map((choice) => choice.page.id)).toEqual(["job-board"]);
    expect(pageChoices(items, "notes", "here")).toEqual([]);
    expect(pageChoices(items, "sheet", null)).toEqual([]);
  });

  it("offers every page when nothing is typed yet, up to the most it shows", () => {
    expect(pageChoices(items, "", null)).toHaveLength(6);
    expect(pageChoices(items, "", null, 2)).toHaveLength(2);
  });

  it("names a new page with what was typed", () => {
    expect(newPageName("  Fresh idea ")).toBe("Fresh idea");
    expect(newPageName("")).toBe("New page");
  });
});
