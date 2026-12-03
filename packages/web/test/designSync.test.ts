import { describe, expect, it } from "vitest";
import { applyChange, newDesign, type Design, type DesignChange } from "@catervas/core";
import { inverseOf } from "../src/designSync";
import { itemLabel, itemWord } from "../src/workspaceItems";

/** A deck with two pieces on its first page and a second page. */
function deck(): Design {
  let design = newDesign("slides", { w: 1920, h: 1080 });
  design.pages[0]!.id = "first";
  design = applyChange(design, {
    op: "addPieces",
    page: "1",
    pieces: [
      { kind: "text", id: "title", x: 100, y: 100, w: 800, text: "Title", size: 90 },
      { kind: "shape", id: "box", x: 0, y: 0, w: 50, h: 50 },
    ],
  }).design;
  return applyChange(design, { op: "addPage", id: "second", background: "#0C0E10" }).design;
}

/** Make a change, then undo it, and say what the design is afterwards. */
function there(design: Design, change: DesignChange): { changed: Design; back: Design } {
  const undo = inverseOf(design, change);
  const changed = applyChange(design, change).design;
  const back = undo.reduce((now, each) => applyChange(now, each).design, changed);
  return { changed, back };
}

describe("undoing a change to a design", () => {
  const first = "first";

  it("puts back the properties a change set, and nothing else", () => {
    const design = deck();
    const { changed, back } = there(design, { op: "changePieces", page: first, changes: [{ id: "title", set: { text: "Shorter", x: 300 } }] });
    expect(changed.pages[0]!.pieces[0]).toMatchObject({ text: "Shorter", x: 300 });
    expect(back).toEqual(design);
  });

  it("puts back a piece moved forward in the stack", () => {
    const design = deck();
    const { changed, back } = there(design, { op: "changePieces", page: first, changes: [{ id: "title", order: "forward" }] });
    expect(changed.pages[0]!.pieces.map((piece) => piece.id)).toEqual(["box", "title"]);
    expect(back).toEqual(design);
  });

  it("removes what was added and brings back what was deleted", () => {
    const design = deck();
    const added = there(design, { op: "addPieces", page: first, pieces: [{ kind: "line", id: "rule", x1: 0, y1: 0, x2: 10, y2: 10 }] });
    expect(added.changed.pages[0]!.pieces).toHaveLength(3);
    expect(added.back).toEqual(design);
    const deleted = there(design, { op: "deletePieces", page: first, ids: ["box"] });
    expect(deleted.changed.pages[0]!.pieces).toHaveLength(1);
    expect(deleted.back).toEqual(design);
  });

  it("brings back a deleted page where it was, with what was on it", () => {
    const design = deck();
    const { changed, back } = there(design, { op: "deletePage", page: first });
    expect(changed.pages.map((page) => page.id)).toEqual(["second"]);
    expect(back).toEqual(design);
    expect(there(design, { op: "addPage", id: "third", at: 1 }).back).toEqual(design);
  });

  it("puts back a page's background and its place", () => {
    const design = deck();
    expect(there(design, { op: "changePage", page: "second", background: "#FFFFFF" }).back).toEqual(design);
    const moved = there(design, { op: "changePage", page: "second", to: 0 });
    expect(moved.changed.pages[0]!.id).toBe("second");
    expect(moved.back).toEqual(design);
  });
});

describe("what a design is called", () => {
  it("is called slides or a creative, never a design", () => {
    expect(itemWord({ kind: "design", madeAs: "slides" })).toBe("slides");
    expect(itemWord({ kind: "design", madeAs: "creative" })).toBe("creative");
    expect(itemWord({ kind: "design" })).toBe("slides");
    expect(itemLabel({ kind: "design", madeAs: "creative" })).toBe("Creative");
    expect(itemLabel({ kind: "spreadsheet" })).toBe("Spreadsheet");
  });
});
