import { describe, expect, it } from "vitest";
import {
  applyChange,
  boxOf,
  inverseOf,
  type DesignChange,
  contrast,
  DesignError,
  describePage,
  layoutPieces,
  LAYOUTS,
  newDesign,
  pageWarnings,
  parseDesign,
  sizeFrom,
  TextPiece,
  textHeight,
  textLines,
  TYPEFACES,
  type Design,
  type LayoutName,
} from "../src/index.js";
import { LETTER_WIDTHS } from "../src/design-widths.js";

const slide = { w: 1920, h: 1080 };
const deck = (): Design => newDesign("slides", slide);
const text = (over: Record<string, unknown> = {}) => TextPiece.parse({ id: "t", kind: "text", x: 100, y: 100, w: 800, text: "Hello", ...over });
const refusal = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(DesignError);
    return (error as Error).message;
  }
  return "";
};

describe("what a design is", () => {
  it("starts with one empty page and Catervas's colours", () => {
    const design = deck();
    expect(design).toMatchObject({ as: "slides", size: slide });
    expect(design.pages).toHaveLength(1);
    expect(design.colours.map((colour) => colour.name)).toContain("Sage");
    expect(parseDesign(JSON.parse(JSON.stringify(design)))).toEqual(design);
  });

  it("does not open what is not a design", () => {
    expect(parseDesign({ markdown: "# A page" })).toBeNull();
    expect(parseDesign({ ...deck(), pages: [] })).toBeNull();
    expect(parseDesign({ ...deck(), size: { w: 50, h: 1080 } })).toBeNull();
  });

  it("finds a page size by its name or takes a width and height", () => {
    expect(sizeFrom({}, "slide")).toEqual(slide);
    expect(sizeFrom({ size: "Portrait post" }, "slide")).toEqual({ w: 1080, h: 1350 });
    expect(sizeFrom({ size: "story" }, "slide")).toEqual({ w: 1080, h: 1920 });
    expect(sizeFrom({ width: 1200, height: 628 }, "slide")).toEqual({ w: 1200, h: 628 });
    expect(refusal(() => sizeFrom({ size: "poster" }, "slide"))).toMatch(/no size named "poster"/);
    expect(refusal(() => sizeFrom({ width: 1200 }, "slide"))).toMatch(/both are needed/);
    expect(refusal(() => sizeFrom({ width: 20, height: 9000 }, "slide"))).toMatch(/100 to 8000/);
  });

  it("has the widths of every typeface it offers", () => {
    for (const id of Object.keys(TYPEFACES)) {
      expect(LETTER_WIDTHS[id]?.regular).toHaveLength(95);
      expect(LETTER_WIDTHS[id]?.bold).toHaveLength(95);
    }
  });
});

describe("changing a design", () => {
  it("adds pieces with ids of their own and fills in what was not said", () => {
    const before = deck();
    const { design, pieceIds, pageId } = applyChange(before, {
      op: "addPieces",
      page: "1",
      pieces: [{ kind: "text", x: 10, y: 10, w: 500, text: "Title" }, { kind: "shape", x: 0, y: 0, w: 10, h: 10 }],
    });
    expect(pageId).toBe(before.pages[0]!.id);
    expect(new Set(pieceIds).size).toBe(2);
    expect(design.pages[0]!.pieces[0]).toMatchObject({ kind: "text", font: "geist", weight: 400, align: "left" });
    expect(design.pages[0]!.pieces[1]).toMatchObject({ kind: "shape", shape: "box", radius: 0 });
    // The design that was given is left as it was.
    expect(before.pages[0]!.pieces).toEqual([]);
  });

  it("changes only the named properties of the named piece", () => {
    let design = applyChange(deck(), {
      op: "addPieces",
      page: "1",
      pieces: [{ kind: "text", id: "a", x: 10, y: 10, w: 500, text: "One" }, { kind: "text", id: "b", x: 10, y: 300, w: 500, text: "Two" }],
    }).design;
    design = applyChange(design, { op: "changePieces", page: "1", changes: [{ id: "a", set: { text: "Shorter", size: 90, kind: "shape", id: "z" } }] }).design;
    expect(design.pages[0]!.pieces[0]).toMatchObject({ id: "a", kind: "text", text: "Shorter", size: 90, x: 10 });
    expect(design.pages[0]!.pieces[1]).toMatchObject({ id: "b", text: "Two" });
  });

  it("moves a piece forward and back in the stack", () => {
    let design = applyChange(deck(), {
      op: "addPieces",
      page: "1",
      pieces: ["a", "b", "c"].map((id) => ({ kind: "shape" as const, id, x: 0, y: 0, w: 10, h: 10 })),
    }).design;
    const order = () => design.pages[0]!.pieces.map((piece) => piece.id).join("");
    design = applyChange(design, { op: "changePieces", page: "1", changes: [{ id: "a", order: "front" }] }).design;
    expect(order()).toBe("bca");
    design = applyChange(design, { op: "changePieces", page: "1", changes: [{ id: "a", order: "backward" }] }).design;
    expect(order()).toBe("bac");
    design = applyChange(design, { op: "changePieces", page: "1", changes: [{ id: "c", order: "back" }] }).design;
    expect(order()).toBe("cba");
  });

  it("refuses what cannot be kept, in a sentence, and changes nothing", () => {
    const design = deck();
    expect(refusal(() => applyChange(design, { op: "addPieces", page: "1", pieces: [{ kind: "text", x: 0, y: 0, w: 100, text: "x", color: "red" }] }))).toMatch(/colour/i);
    expect(refusal(() => applyChange(design, { op: "addPieces", page: "1", pieces: [{ kind: "text", x: 0, y: 0, w: 100, text: "x", font: "comic" }] }))).toMatch(/font/);
    expect(refusal(() => applyChange(design, { op: "addPieces", page: "1", pieces: [{ kind: "picture", x: 0, y: 0, w: 100, h: 100 }] }))).toMatch(/file/);
    expect(refusal(() => applyChange(design, { op: "addPieces", page: "7", pieces: [] }))).toMatch(/no slide "7".*one slide/);
    expect(refusal(() => applyChange(design, { op: "changePieces", page: "1", changes: [{ id: "nope", set: { x: 1 } }] }))).toMatch(/no piece with the id "nope"/);
    expect(refusal(() => applyChange(design, { op: "deletePieces", page: "1", ids: ["nope"] }))).toMatch(/no piece/);
    expect(refusal(() => applyChange(design, { op: "deletePage", page: "1" }))).toMatch(/at least one slide/);
    expect(refusal(() => applyChange(design, { op: "changePage", page: "1", background: "blue" }))).toMatch(/colour/);
  });

  it("adds, moves, copies and deletes pages", () => {
    let design = deck();
    const first = design.pages[0]!.id;
    design = applyChange(design, { op: "changePage", page: first, background: "#0C0E10" }).design;
    const added = applyChange(design, { op: "addPage", pieces: [{ kind: "text", x: 0, y: 0, w: 100, text: "Second" }] });
    design = added.design;
    // A new page takes the background of the page before it unless told otherwise.
    expect(design.pages[1]).toMatchObject({ id: added.pageId, background: "#0C0E10" });
    design = applyChange(design, { op: "addPage", at: 0, background: "#FFFFFF" }).design;
    expect(design.pages.map((page) => page.background)).toEqual(["#FFFFFF", "#0C0E10", "#0C0E10"]);
    design = applyChange(design, { op: "changePage", page: first, to: 2 }).design;
    expect(design.pages[2]!.id).toBe(first);
    const copied = applyChange(design, { op: "copyPage", page: added.pageId! });
    design = copied.design;
    expect(design.pages).toHaveLength(4);
    const [original, copy] = [design.pages.find((page) => page.id === added.pageId)!, design.pages.find((page) => page.id === copied.pageId)!];
    expect(copy.pieces[0]).toMatchObject({ text: "Second" });
    expect(copy.pieces[0]!.id).not.toBe(original.pieces[0]!.id);
    design = applyChange(design, { op: "deletePage", page: copied.pageId! }).design;
    expect(design.pages).toHaveLength(3);
  });
});

describe("putting a change back", () => {
  const stack = (design: Design) => design.pages[0]!.pieces.map((piece) => piece.id).join("");
  const three = () =>
    applyChange(deck(), { op: "addPieces", page: "1", pieces: ["a", "b", "c"].map((id) => ({ kind: "shape" as const, id, x: 0, y: 0, w: 10, h: 10 })) }).design;
  const undone = (design: Design, change: DesignChange) => {
    const back = inverseOf(design, change);
    return back.reduce((now, each) => applyChange(now, each).design, applyChange(design, change).design);
  };

  it("puts deleted pieces back where they were in the stack, not on top", () => {
    const design = three();
    expect(stack(undone(design, { op: "deletePieces", page: "1", ids: ["a"] }))).toBe("abc");
    expect(stack(undone(design, { op: "deletePieces", page: "1", ids: ["a", "c"] }))).toBe("abc");
    expect(undone(design, { op: "deletePieces", page: "1", ids: ["b"] })).toEqual(design);
  });

  it("puts a piece back after any move in the stack, also one that moved nothing", () => {
    const design = three();
    for (const order of ["front", "back", "forward", "backward"] as const) {
      for (const id of ["a", "b", "c"]) {
        expect(stack(undone(design, { op: "changePieces", page: "1", changes: [{ id, order }] })), `${id} ${order}`).toBe("abc");
      }
    }
  });

  it("knows which pieces and page a change made when it did not name them", () => {
    const design = deck();
    const change: DesignChange = { op: "addPieces", page: "1", pieces: [{ kind: "shape", x: 0, y: 0, w: 5, h: 5 }] };
    const result = applyChange(design, change);
    const back = inverseOf(design, change, result).reduce((now, each) => applyChange(now, each).design, result.design);
    expect(back).toEqual(design);
    const page = applyChange(design, { op: "addPage" });
    expect(inverseOf(design, { op: "addPage" }, page)).toEqual([{ op: "deletePage", page: page.pageId }]);
  });
});

describe("what a design refuses to hold", () => {
  it("refuses a new page with more pieces than a page can hold", () => {
    const pieces = Array.from({ length: 301 }, () => ({ kind: "shape" as const, x: 0, y: 0, w: 5, h: 5 }));
    expect(refusal(() => applyChange(deck(), { op: "addPage", pieces }))).toMatch(/up to 300 pieces/);
  });

  it("leaves out marks that cannot be seen and that an exported file cannot hold", () => {
    const design = applyChange(deck(), { op: "addPieces", page: "1", pieces: [{ kind: "text", x: 0, y: 0, w: 100, text: "One\u0001\ftwo\n\tthree" }] }).design;
    expect(design.pages[0]!.pieces[0]).toMatchObject({ text: "Onetwo\n\tthree" });
  });
});

describe("how tall a text box is", () => {
  it("breaks lines where the words stop fitting", () => {
    // In Arial at size 100 each "a" is 55.6 wide and a space 27.8, so "aaaa aaaa" is 472.6 wide.
    const piece = text({ font: "arial", size: 100, text: "aaaa aaaa aaaa", w: 480, lineHeight: 1.2 });
    expect(textLines(piece)).toEqual(["aaaa aaaa", "aaaa"]);
    expect(textHeight(piece)).toBe(240);
    expect(textLines({ ...piece, w: 470 })).toEqual(["aaaa", "aaaa", "aaaa"]);
  });

  it("keeps the line breaks that were typed, and empty lines", () => {
    expect(textLines(text({ text: "One\n\nThree" }))).toEqual(["One", "", "Three"]);
    expect(textHeight(text({ text: "", size: 50, lineHeight: 1 }))).toBe(50);
  });

  it("cuts a word that is wider than its box", () => {
    const lines = textLines(text({ font: "courier", size: 100, w: 300, text: "abcdefghijkl" }));
    // Every Courier letter is 60 wide at this size, so five fit on a line.
    expect(lines).toEqual(["abcde", "fghij", "kl"]);
  });

  it("makes bold wider than regular", () => {
    const regular = text({ font: "geist", text: "Wide words here", size: 100, w: 5000 });
    expect(boxOf({ ...regular, w: 600, weight: 700 }).h).toBeGreaterThanOrEqual(boxOf({ ...regular, w: 600 }).h);
  });
});

describe("what looks wrong on a page", () => {
  const page = (pieces: Record<string, unknown>[], background = "#E6E4DF") =>
    applyChange({ ...deck(), pages: [{ id: "p", background, pieces: [] }] }, { op: "addPieces", page: "p", pieces: pieces as never }).design.pages[0]!;

  it("says nothing about a page that is fine", () => {
    expect(pageWarnings(page([{ kind: "text", x: 120, y: 120, w: 1200, text: "A clear title", size: 90 }]), slide)).toEqual([]);
  });

  it("reports text over the edge, with how far", () => {
    const [warning] = pageWarnings(page([{ kind: "text", id: "t1", x: 1500, y: 100, w: 600, text: "Too far right", size: 60 }]), slide);
    expect(warning).toMatch(/The text "Too far right" \(t1\) runs 180 units over the slide's edge/);
  });

  it("reports a piece that is wholly outside the page, but not a band run off the edge on purpose", () => {
    const warnings = pageWarnings(page([{ kind: "shape", id: "gone", x: 3000, y: 0, w: 100, h: 100 }, { kind: "shape", x: -50, y: 900, w: 2100, h: 300 }]), slide);
    expect(warnings).toEqual(['The shape "gone" is wholly outside the slide, so it will not be seen.']);
  });

  it("reports words that run into another text box", () => {
    const warnings = pageWarnings(
      page([
        { kind: "text", id: "a", x: 100, y: 100, w: 400, size: 80, text: "A long title that takes several lines" },
        { kind: "text", id: "b", x: 100, y: 250, w: 400, size: 40, text: "The line below" },
      ]),
      slide,
    );
    expect(warnings.join(" ")).toMatch(/\(a\) runs into the text "The line below" \(b\)/);
  });

  it("reports type too small to read on this page", () => {
    expect(pageWarnings(page([{ kind: "text", x: 100, y: 100, w: 400, size: 10, text: "Tiny" }]), slide).join(" ")).toMatch(/size 10.*Use 16 or more/);
  });

  it("reports words too close in colour to what is behind them", () => {
    const onPage = pageWarnings(page([{ kind: "text", x: 100, y: 100, w: 400, size: 60, text: "Faint", color: "#DAD8D2" }]), slide);
    expect(onPage.join(" ")).toMatch(/#DAD8D2 on #E6E4DF/);
    // The same words over a dark box are fine, and over a picture nothing is claimed.
    const onBox = page([{ kind: "shape", x: 0, y: 0, w: 900, h: 600, fill: "#0C0E10" }, { kind: "text", x: 100, y: 100, w: 400, size: 60, text: "Faint", color: "#DAD8D2" }]);
    expect(pageWarnings(onBox, slide)).toEqual([]);
    const onPicture = page([{ kind: "picture", x: 0, y: 0, w: 900, h: 600, file: "file_1" }, { kind: "text", x: 100, y: 100, w: 400, size: 60, text: "Faint", color: "#DAD8D2" }]);
    expect(pageWarnings(onPicture, slide)).toEqual([]);
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
  });
});

describe("layouts", () => {
  const sizes = [slide, { w: 1080, h: 1080 }, { w: 1080, h: 1350 }, { w: 1080, h: 1920 }, { w: 1240, h: 1754 }];
  const words = {
    title: "Many agents, one computer",
    subtitle: "A review of the launch, November 2026",
    heading: "How Catervas keeps them apart",
    text: "Each agent has a home, a project folder and ports of its own, and reaches only what it was given.",
    columns: [
      { heading: "A home of its own", text: "Settings, skills and sign-ins that no other agent can open." },
      { heading: "Ports of its own", text: "Twenty addresses for each agent." },
      { heading: "One shared workspace", text: "Documents, spreadsheets and designs for the agents you choose." },
    ],
    picture: "file_1",
  };

  it.each(Object.keys(LAYOUTS) as LayoutName[])("places the %s layout on every page size with nothing looking wrong", (layout) => {
    for (const size of sizes) {
      for (const background of ["#E6E4DF", "#0C0E10"]) {
        const design = { ...newDesign("slides", size), pages: [{ id: "p", background, pieces: [] }] };
        const made = applyChange(design, { op: "addPieces", page: "p", pieces: layoutPieces(layout, words, size, background) }).design;
        expect(pageWarnings(made.pages[0]!, size), `${layout} at ${size.w} by ${size.h} on ${background}`).toEqual([]);
      }
    }
  });

  it("puts the words where the layout has places for them", () => {
    const pieces = layoutPieces("columns", words, slide, "#E6E4DF");
    expect(pieces.filter((piece) => piece.kind === "text").map((piece) => piece.text)).toEqual([
      words.heading,
      ...words.columns.flatMap((column) => [column.heading, column.text]),
    ]);
    expect(layoutPieces("blank", words, slide, "#E6E4DF")).toEqual([]);
    expect(layoutPieces("picture", { heading: "No picture yet" }, slide, "#E6E4DF")[0]).toMatchObject({ kind: "shape" });
    expect(layoutPieces("picture", words, slide, "#E6E4DF")[0]).toMatchObject({ kind: "picture", file: "file_1" });
  });

  it("describes a page with each text box's height and what looks wrong", () => {
    const design = applyChange(deck(), { op: "addPieces", page: "1", pieces: [{ kind: "text", x: 0, y: 0, w: 400, size: 100, lineHeight: 1, text: "Hi" }] }).design;
    const described = describePage(design.pages[0]!, 1, slide);
    expect(described.pieces[0]).toMatchObject({ height: 100, lines: 1 });
    expect(described.warnings).toEqual([]);
  });
});
