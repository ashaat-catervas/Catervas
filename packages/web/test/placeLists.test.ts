import { describe, expect, it } from "vitest";
import type { GroupBoard, WorkspaceItemSummary } from "@catervas/daemon";
import type { BoardDoc } from "@catervas/core";
import { pagesDashboard } from "../src/pagesDashboard";
import { boardPreview, pageExcerpt, RECENT_DAYS } from "../src/placeLists";
import { placeOf } from "../src/space";
import { boardsShown } from "../src/WhiteboardsDashboard";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;
const page = (id: string, updatedAt: number, more: Partial<WorkspaceItemSummary> = {}): WorkspaceItemSummary =>
  ({ id, kind: "page", name: id, folderId: null, path: id, createdAt: 0, updatedAt, updatedBy: null, ...more }) as WorkspaceItemSummary;
const base = { pins: [], agentNames: new Map([["ag_1", "Rae"]]), myPersonId: "me", query: "", changedBy: "anyone" as const, now: NOW };

// The owner's wish of 22 November: Pages on the rail opens a column of pages only, with All, Mine, Favourites
// (kept as the pins Catervas already has) and Recent, as ClickUp's Docs does.
describe("the lists of the Pages column", () => {
  const items = [
    page("mine-old", NOW - 30 * DAY),
    page("agent-new", NOW - DAY, { updatedBy: "ag_1" }),
    page("bo-new", NOW - 2 * DAY, { updatedByPerson: { id: "bo", name: "Bo" } }),
  ];
  const ids = (list: "all" | "mine" | "pinned" | "recent", pins = base.pins as { kind: "item"; id: string }[]) =>
    pagesDashboard(items, { ...base, pins, list }).all.map((entry) => entry.page.id);

  it("shows every page, the ones the person changed last, the pinned ones and those changed this week", () => {
    expect(ids("all")).toEqual(["agent-new", "bo-new", "mine-old"]);
    expect(ids("mine")).toEqual(["mine-old"]);
    expect(ids("pinned", [{ kind: "item", id: "bo-new" }])).toEqual(["bo-new"]);
    expect(ids("recent")).toEqual(["agent-new", "bo-new"]);
    expect(RECENT_DAYS).toBe(7);
  });

  it("shows a chosen list as one set of cards, without the pinned and recent cards above it", () => {
    const view = pagesDashboard(items, { ...base, pins: [{ kind: "item", id: "bo-new" }], list: "mine" });
    expect(view.pinned).toEqual([]);
    expect(view.recent).toEqual([]);
    expect(view.total).toBe(3);
  });
});

describe("a page's first lines on its card", () => {
  it("keeps the words and leaves out the marks of headings, lists, links, emphasis and inner pages", () => {
    const markdown = [
      "# The plan",
      "",
      "↳ [[Design]]",
      "- [x] Ship **the first** part, see [[Plan/Costs]] and [the site](https://catervas.com)",
      "> A quote with `code` and $E = mc^2$",
      "---",
      "| a | b |",
      "|---|---|",
    ].join("\n");
    expect(pageExcerpt(markdown)).toBe("The plan Ship the first part, see Costs and the site A quote with code and E = mc^2 a b");
  });

  it("leaves out a first heading that only repeats the page's name", () => {
    expect(pageExcerpt("# Launch plan\n\nWe launch in December.", 220, "Launch plan")).toBe("We launch in December.");
    expect(pageExcerpt("# Another title\n\nText", 220, "Launch plan")).toBe("Another title Text");
  });

  it("ends a long page with an ellipsis, and an empty page gives nothing", () => {
    const text = pageExcerpt("word ".repeat(200), 50);
    expect(text.length).toBe(50);
    expect(text.endsWith("…")).toBe(true);
    expect(pageExcerpt("")).toBe("");
  });
});

describe("the Whiteboards dashboard", () => {
  const boards = [
    { id: "b2", name: "Roadmap", workflows: 0 },
    { id: "b1", name: "Cloud plan", workflows: 2 },
    { id: "b3", name: "Jobs", workflows: 1 },
  ] as GroupBoard[];

  it("lists every whiteboard by name, or only the pinned ones in the order pinned, and searches names", () => {
    expect(boardsShown(boards, { list: "all", pinnedIds: [], query: "" }).map((board) => board.id)).toEqual(["b1", "b3", "b2"]);
    expect(boardsShown(boards, { list: "pinned", pinnedIds: ["b3", "b2"], query: "" }).map((board) => board.id)).toEqual(["b3", "b2"]);
    expect(boardsShown(boards, { list: "all", pinnedIds: [], query: "PLAN" }).map((board) => board.id)).toEqual(["b1"]);
  });

  it("belongs to the Whiteboards place on the rail", () => {
    expect(placeOf({ page: "groups", workspaceTab: "whiteboards" })).toBe("whiteboards");
    expect(placeOf({ page: "board", workspaceTab: "overview" })).toBe("whiteboards");
  });

  it("draws a small picture of what is on a board, framed around all of it, and nothing for an empty board", () => {
    const doc = {
      items: [
        { id: "n", kind: "note", x: 0, y: 0, width: 100, height: 50, text: "" },
        { id: "s", kind: "shape", x: 200, y: 100, width: 100, height: 100, text: "" },
      ],
      arrows: [],
      workflows: [{ id: "w", x: -100, y: 300, width: 50, height: 50, steps: [], links: [] }],
    } as unknown as BoardDoc;
    const preview = boardPreview(doc)!;
    expect(preview.shapes.map((shape) => shape.tone)).toEqual(["frame", "note", "box"]);
    expect(boardPreview({ ...doc, arrows: [{ id: "x", from: "n", to: "s" }] } as unknown as BoardDoc)!.lines).toEqual([{ x1: 50, y1: 25, x2: 250, y2: 150 }]);
    const [left, top, width, height] = preview.viewBox.split(" ").map(Number);
    expect(left).toBeLessThan(-100);
    expect(top).toBeLessThan(0);
    expect(left! + width!).toBeGreaterThan(300);
    expect(top! + height!).toBeGreaterThan(350);
    expect(boardPreview({ items: [], arrows: [], workflows: [] })).toBeNull();
    expect(boardPreview(undefined)).toBeNull();
  });
});
