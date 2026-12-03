import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { WorkspaceItemSummary } from "@catervas/daemon";
import { changedByWords, filesDashboard, pagesDashboard, RECENT_COUNT } from "../src/pagesDashboard";
import { placeOf } from "../src/space";

const page = (id: string, name: string, updatedAt: number, more: Partial<WorkspaceItemSummary> = {}): WorkspaceItemSummary =>
  ({ id, kind: "page", name, folderId: null, path: name, createdAt: 0, updatedAt, updatedBy: null, ...more }) as WorkspaceItemSummary;
const agents = new Map([["ag_1", "Rae"]]);
const base = { pins: [], agentNames: agents, myPersonId: "me", query: "", changedBy: "anyone" as const };

// Until 2026-11-23 the Pages place opened the workspace's list of every kind of file, with only names.
describe("the Pages dashboard", () => {
  const items = [
    page("p1", "Plan", 10),
    page("p2", "Design", 30, { path: "Plan/Design", updatedBy: "ag_1" }),
    page("p3", "Notes", 20, { updatedByPerson: { id: "bo", name: "Bo" } }),
    { ...page("s1", "Budget", 40), kind: "spreadsheet" } as WorkspaceItemSummary,
  ];

  it("lists only pages, newest change first, with who changed each last", () => {
    const view = pagesDashboard(items, base);
    expect(view.all.map((entry) => entry.page.id)).toEqual(["p2", "p3", "p1"]);
    expect(view.all.map((entry) => entry.changedBy)).toEqual(["Rae", "Bo", "You"]);
    expect(view.total).toBe(3);
  });

  it("puts pinned pages first, in the order pinned, and shows the most recent as cards", () => {
    const view = pagesDashboard(items, { ...base, pins: [{ kind: "item", id: "p1" }, { kind: "item", id: "s1" }, { kind: "link", url: "https://x.test/", label: "x" }] });
    expect(view.pinned.map((entry) => entry.page.id)).toEqual(["p1"]);
    expect(view.recent.length).toBeLessThanOrEqual(RECENT_COUNT);
  });

  it("searches names, the pages a page sits inside and who changed it, and narrows to agents or people", () => {
    expect(pagesDashboard(items, { ...base, query: "plan" }).all.map((entry) => entry.page.id)).toEqual(["p2", "p1"]);
    expect(pagesDashboard(items, { ...base, query: "bo" }).all.map((entry) => entry.page.id)).toEqual(["p3"]);
    expect(pagesDashboard(items, { ...base, changedBy: "agents" }).all.map((entry) => entry.page.id)).toEqual(["p2"]);
    expect(pagesDashboard(items, { ...base, changedBy: "people" }).all.map((entry) => entry.page.id)).toEqual(["p3", "p1"]);
    // While searching, the cards would only repeat the list.
    expect(pagesDashboard(items, { ...base, query: "plan", pins: [{ kind: "item", id: "p1" }] }).pinned).toEqual([]);
  });

  it("says You for the person's own change and names an agent no longer listed plainly", () => {
    expect(changedByWords(page("x", "X", 1, { updatedByPerson: { id: "me", name: "Me" } }), agents, "me")).toBe("You");
    expect(changedByWords(page("x", "X", 1, { updatedBy: "ag_gone" }), agents, "me")).toBe("An agent");
  });

  it("belongs to the Pages place on the rail, as the All files tab does", () => {
    expect(placeOf({ page: "groups", workspaceTab: "pages" })).toBe("pages");
    expect(placeOf({ page: "groups", workspaceTab: "items" })).toBe("pages");
  });
});

// The owner's wish of 22 November: in the sidebar each kind of thing has a list of its own.
describe("the workspace's sidebar", () => {
  it("lists pages, then whiteboards, then slides, sheets and creatives, each under its own heading", () => {
    const rail = readFileSync(new URL("../src/Rail.tsx", import.meta.url), "utf8");
    const branch = rail.slice(rail.indexOf('<ul className="unfold space-y-0.5 pt-0.5">'));
    const pages = branch.indexOf("<PagesHeading");
    const boards = branch.indexOf("<SidebarHeading>Whiteboards</SidebarHeading>");
    const files = branch.indexOf("<SidebarHeading>{SLIDES_SHEETS_CREATIVES}</SidebarHeading>");
    expect(pages).toBeGreaterThan(0);
    expect(boards).toBeGreaterThan(pages);
    expect(files).toBeGreaterThan(boards);
    expect(branch.indexOf("<BoardRow")).toBeGreaterThan(boards);
    expect(branch).not.toContain("<SidebarHeading>Folders</SidebarHeading>");
  });
});

// Since 2026-11-25 spreadsheets, slides and creatives have a dashboard of their own, laid out as the Pages one is.
describe("the Sheets and slides dashboard", () => {
  const items = [
    page("p1", "Plan", 50),
    { ...page("s1", "Budget", 40), kind: "spreadsheet", folderId: "f1" } as WorkspaceItemSummary,
    { ...page("d1", "Deck", 30), kind: "design", madeAs: "slides", updatedBy: "ag_1" } as WorkspaceItemSummary,
    { ...page("d2", "Advert", 20), kind: "design", madeAs: "creative" } as WorkspaceItemSummary,
  ];
  const files = { pins: [], agentNames: agents, myPersonId: "me", folderPaths: new Map([["f1", "Finance"]]), query: "", kind: "all" as const };

  it("lists only spreadsheets, slides and creatives, newest change first, with the folder each is in", () => {
    const view = filesDashboard(items, files);
    expect(view.all.map((entry) => entry.page.id)).toEqual(["s1", "d1", "d2"]);
    expect(view.all[0]!.folder).toBe("Finance");
    expect(view.total).toBe(3);
  });

  it("narrows to one kind, and finds a file by its folder or by who changed it", () => {
    expect(filesDashboard(items, { ...files, kind: "slides" }).all.map((entry) => entry.page.id)).toEqual(["d1"]);
    expect(filesDashboard(items, { ...files, kind: "creative" }).all.map((entry) => entry.page.id)).toEqual(["d2"]);
    expect(filesDashboard(items, { ...files, query: "finance" }).all.map((entry) => entry.page.id)).toEqual(["s1"]);
    expect(filesDashboard(items, { ...files, query: "rae" }).all.map((entry) => entry.page.id)).toEqual(["d1"]);
    // A kind chosen hides the cards, which would only repeat the list.
    expect(filesDashboard(items, { ...files, kind: "slides", pins: [{ kind: "item", id: "d1" }] }).pinned).toEqual([]);
  });

  it("keeps the pinned ones first and has the column's Mine and Pinned lists", () => {
    const pins = [{ kind: "item" as const, id: "d2" }, { kind: "item" as const, id: "p1" }];
    expect(filesDashboard(items, { ...files, pins }).pinned.map((entry) => entry.page.id)).toEqual(["d2"]);
    expect(filesDashboard(items, { ...files, pins, list: "pinned" }).all.map((entry) => entry.page.id)).toEqual(["d2"]);
    expect(filesDashboard(items, { ...files, list: "mine" }).all.map((entry) => entry.page.id)).toEqual(["s1", "d2"]);
  });
});
