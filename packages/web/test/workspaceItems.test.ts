import { describe, expect, it } from "vitest";
import {
  foldersIn,
  isInside,
  itemsIn,
  moveTargets,
  recentItems,
  trailTo,
  type FolderSummary,
  type WorkspaceItemSummary,
} from "../src/workspaceItems";

const folders: FolderSummary[] = [
  { id: "f1", name: "Reports", parentId: null, path: "Reports" },
  { id: "f2", name: "2026", parentId: "f1", path: "Reports/2026" },
  { id: "f3", name: "March", parentId: "f2", path: "Reports/2026/March" },
  { id: "f4", name: "archive", parentId: null, path: "archive" },
];

const item = (id: string, folderId: string | null): WorkspaceItemSummary => ({
  id,
  kind: "spreadsheet",
  name: id,
  folderId,
  createdAt: 0,
  updatedAt: 0,
  updatedBy: null,
});

describe("a workspace's folders", () => {
  it("lists the folders directly inside one, by name whatever the case", () => {
    expect(foldersIn(folders, null).map((f) => f.name)).toEqual(["archive", "Reports"]);
    expect(foldersIn(folders, "f1").map((f) => f.id)).toEqual(["f2"]);
    expect(foldersIn(folders, "f3")).toEqual([]);
  });

  it("lists the items directly inside one, or at the top", () => {
    const items = [item("a", null), item("b", "f1"), item("c", "f2")];
    expect(itemsIn(items, null).map((i) => i.id)).toEqual(["a"]);
    expect(itemsIn(items, "f1").map((i) => i.id)).toEqual(["b"]);
  });

  it("gives the way to a folder from the top down", () => {
    expect(trailTo(folders, "f3").map((f) => f.name)).toEqual(["Reports", "2026", "March"]);
    expect(trailTo(folders, null)).toEqual([]);
    expect(trailTo(folders, "gone")).toEqual([]);
  });

  it("knows which folders sit inside another", () => {
    expect(isInside(folders, "f3", "f1")).toBe(true);
    expect(isInside(folders, "f1", "f1")).toBe(true);
    expect(isInside(folders, "f4", "f1")).toBe(false);
  });

  it("offers every place to move an item, and leaves a moving folder out of its own targets", () => {
    expect(moveTargets(folders).map((t) => t.label)).toEqual([
      "Top of the workspace",
      "archive",
      "Reports",
      "Reports/2026",
      "Reports/2026/March",
    ]);
    expect(moveTargets(folders, { folderId: "f2" }).map((t) => t.id)).toEqual([null, "f4", "f1"]);
  });

  it("does not go round for ever when a chain of folders is damaged", () => {
    const loop: FolderSummary[] = [
      { id: "x", name: "x", parentId: "y", path: "x" },
      { id: "y", name: "y", parentId: "x", path: "y" },
    ];
    expect(trailTo(loop, "x").length).toBeLessThanOrEqual(32);
  });
});

describe("a workspace's newest items", () => {
  it("lists those made most recently first, however recently the others changed, and no more than asked", () => {
    const items = ["a", "b", "c", "d", "e", "f", "g"].map((id, at) => ({ ...item(id, at % 2 ? "f1" : null), createdAt: at, updatedAt: 100 - at }));
    expect(recentItems(items, 5).map((i) => i.id)).toEqual(["g", "f", "e", "d", "c"]);
    expect(recentItems(items.slice(0, 2), 5).map((i) => i.id)).toEqual(["b", "a"]);
    expect(items.map((i) => i.id)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
  });
});
