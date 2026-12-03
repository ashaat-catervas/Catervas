import { describe, expect, it } from "vitest";
import { anchorMoved } from "../src/Menu";
import { opensToLeft } from "../src/Rail";

// 27 November 2026: a scroll that moved nothing closed the New agent menu before its question could be answered.
describe("whether a scroll moved a menu's button", () => {
  it("is no when the button is where it was, and yes once it moved by more than a pixel", () => {
    expect(anchorMoved({ top: 83, left: 1128 }, { top: 83, left: 1128 })).toBe(false);
    expect(anchorMoved({ top: 83, left: 1128 }, { top: 83.5, left: 1128.4 })).toBe(false);
    expect(anchorMoved({ top: 83, left: 1128 }, { top: 40, left: 1128 })).toBe(true);
    expect(anchorMoved({ top: 83, left: 1128 }, { top: 83, left: 1100 })).toBe(true);
  });
});


// 27 November 2026: the New agent menu at the top right of a workspace's Home ran past the window's right edge.
describe("where a workspace's New agent menu opens", () => {
  it("opens from the button's right edge when there is no room on its right, and from its left edge otherwise", () => {
    expect(opensToLeft({ left: 1128, right: 1240 }, 1300)).toBe(true);
    expect(opensToLeft({ left: 400, right: 512 }, 1300)).toBe(false);
    // A window too narrow either way keeps the usual side.
    expect(opensToLeft({ left: 100, right: 200 }, 300)).toBe(false);
    expect(opensToLeft(null, 1300)).toBe(false);
  });
});
