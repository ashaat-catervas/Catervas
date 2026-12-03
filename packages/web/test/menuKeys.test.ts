import { describe, expect, it } from "vitest";
import { menuMove } from "../src/menuKeys.js";

const labels = ["Stop", "Restart", "Details", "Settings", "Duplicate", "Delete…"];

describe("the keys of a menu", () => {
  it("step with the arrows and wrap around", () => {
    expect(menuMove("ArrowDown", 0, labels)).toBe(1);
    expect(menuMove("ArrowDown", 5, labels)).toBe(0);
    expect(menuMove("ArrowUp", 0, labels)).toBe(5);
    expect(menuMove("ArrowDown", -1, labels)).toBe(0);
  });

  it("go to the first and last entry with Home and End", () => {
    expect(menuMove("Home", 3, labels)).toBe(0);
    expect(menuMove("End", 0, labels)).toBe(5);
  });

  it("go to the next entry that begins with a typed letter, in turn", () => {
    expect(menuMove("d", 0, labels)).toBe(2);
    expect(menuMove("d", 2, labels)).toBe(4);
    expect(menuMove("D", 4, labels)).toBe(5);
    expect(menuMove("d", 5, labels)).toBe(2);
    expect(menuMove("s", 1, labels)).toBe(3);
  });

  it("leave other keys alone", () => {
    expect(menuMove("x", 0, labels)).toBeNull();
    expect(menuMove("Enter", 0, labels)).toBeNull();
    expect(menuMove(" ", 0, labels)).toBeNull();
    expect(menuMove("ArrowDown", 0, [])).toBeNull();
  });
});
