import { describe, expect, it } from "vitest";
import { IN_APPS_AT_FIRST, movePlace, NEW_FOR_MS, newPlaces, railLayoutFrom } from "../src/railApps";
import { addedTabsFrom, ALL_TABS, MAIN_TABS, tabRow } from "../src/tabRow";

describe("the New tag in the Apps menu", () => {
  it("shows Visibility as new for two weeks from the first time this browser shows it", () => {
    const first = newPlaces(null, 1000);
    expect(first.shown).toEqual(["visibility"]);
    expect(newPlaces(first.save, 1000 + NEW_FOR_MS - 1).shown).toEqual(["visibility"]);
    expect(newPlaces(first.save, 1000 + NEW_FOR_MS).shown).toEqual([]);
    // The first time is kept, not moved on by later visits.
    expect(JSON.parse(newPlaces(first.save, 5000).save)).toEqual({ visibility: 1000 });
    expect(newPlaces("not json", 7).shown).toEqual(["visibility"]);
  });
});

describe("the places on the dark rail and behind Apps", () => {
  it("keeps Board, Schedule, Whiteboards and Visibility behind Apps in a new browser", () => {
    expect(railLayoutFrom(null)).toEqual({ rail: ["pages", "files", "library"], apps: ["board", "jobs", "whiteboards", "visibility"] });
    expect(railLayoutFrom("not json").apps).toEqual(IN_APPS_AT_FIRST);
  });

  it("keeps the order the person chose, and puts a place it never saw where a new browser would", () => {
    const saved = JSON.stringify({ rail: ["jobs", "pages"], apps: ["whiteboards", "board"] });
    // Visibility came on 5 December 2026, after this layout was saved: it goes behind Apps, after the lowest of the places before it.
    expect(railLayoutFrom(saved)).toEqual({ rail: ["jobs", "pages", "files", "library"], apps: ["whiteboards", "board", "visibility"] });
  });

  it("reads a layout saved while Calendar and Email were places without them", () => {
    const saved = JSON.stringify({ rail: ["email", "pages"], apps: ["calendar", "board", "jobs"] });
    expect(railLayoutFrom(saved)).toEqual({ rail: ["pages", "files", "library"], apps: ["board", "jobs", "whiteboards", "visibility"] });
  });

  it("forgets places that no longer exist and counts a place on both sides only once, on the rail", () => {
    const saved = JSON.stringify({ rail: ["gone", "jobs", "jobs"], apps: ["jobs", "board"] });
    const layout = railLayoutFrom(saved);
    expect(layout.rail.filter((each) => each === "jobs")).toHaveLength(1);
    expect(layout.apps).not.toContain("jobs");
    expect([...layout.rail, ...layout.apps]).not.toContain("gone");
  });

  it("moves a place onto the rail before another, or to the end of either side", () => {
    const start = railLayoutFrom(null);
    expect(movePlace(start, "jobs", "rail", "files").rail).toEqual(["pages", "jobs", "files", "library"]);
    expect(movePlace(start, "jobs", "rail").rail).toEqual(["pages", "files", "library", "jobs"]);
    expect(movePlace(start, "jobs", "rail").apps).toEqual(["board", "whiteboards", "visibility"]);
    expect(movePlace(start, "pages", "apps").apps).toEqual([...IN_APPS_AT_FIRST, "pages"]);
    expect(movePlace(start, "whiteboards", "apps", "board").apps).toEqual(["whiteboards", "board", "jobs", "visibility"]);
  });

  it("changes nothing when a place is dropped on itself", () => {
    const start = railLayoutFrom(null);
    expect(movePlace(start, "files", "rail", "files")).toBe(start);
  });
});

describe("the tabs of a workspace's page", () => {
  const offered = ["overview", "list", "board", "jobs", "goal", "pages", "files", "whiteboards", "items"] as const;

  it("shows only Overview, Board, Pages and Sheets and slides at first, and the rest behind +", () => {
    const { row, extra, visiting } = tabRow(offered, [], "overview");
    expect(row).toEqual(["overview", "board", "pages", "files"]);
    expect(extra).toEqual(["list", "jobs", "goal", "whiteboards", "items"]);
    expect(visiting).toBeNull();
  });

  it("adds a tab the person chose to the row, in its usual place", () => {
    expect(tabRow(offered, ["jobs", "list"], "overview").row).toEqual(["overview", "list", "board", "jobs", "pages", "files"]);
  });

  it("shows a tab opened from elsewhere while it is open, without adding it", () => {
    const { row, extra, visiting } = tabRow(offered, [], "jobs");
    expect(row).toContain("jobs");
    expect(extra).toContain("jobs");
    expect(visiting).toBe("jobs");
  });

  it("leaves out a tab this Catervas does not offer, even one the person added", () => {
    expect(tabRow(["overview", "board", "pages", "files"], ["jobs"], "overview").row).toEqual(MAIN_TABS);
  });

  it("reads back only tabs that exist and are not already main", () => {
    expect(addedTabsFrom('["jobs","board","gone","jobs"]', ALL_TABS)).toEqual(["jobs"]);
    // Calendar and Email left on 29 November 2026; a browser that added them keeps the rest.
    expect(addedTabsFrom('["calendar","email","list"]', ALL_TABS)).toEqual(["list"]);
    expect(addedTabsFrom("{}", ALL_TABS)).toEqual([]);
    expect(addedTabsFrom(null, ALL_TABS)).toEqual([]);
  });
});
