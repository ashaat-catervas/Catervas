import { describe, expect, it } from "vitest";
import emojilib from "emojilib";
import { emojiEntries, gridStep, rememberEmoji, searchEmojis } from "../src/emoji";

const entries = emojiEntries(emojilib as Record<string, string[]>);
const found = (query: string, limit?: number) => searchEmojis(entries, query, limit).map((each) => each.emoji);

describe("the emoji chooser's list", () => {
  it("holds well over a thousand emojis, with plain words", () => {
    expect(entries.length).toBeGreaterThan(1500);
    expect(entries.find((each) => each.emoji === "📘")?.words[0]).toBe("blue book");
  });

  it("leaves out the emojis the browser cannot draw", () => {
    expect(emojiEntries({ "📘": ["blue_book"], "🫍": ["new_one"] }, (emoji) => emoji === "📘").map((each) => each.emoji)).toEqual(["📘"]);
  });
});

describe("searching for an emoji", () => {
  it("finds an emoji by the start of its name or of one of its words, in any case", () => {
    expect(found("rocket")[0]).toBe("🚀");
    expect(found("Blue bo")).toContain("📘");
    expect(found("launch")).toContain("🚀");
    expect(found("book")).toContain("📘");
  });

  it("puts those whose name begins with what was typed first", () => {
    const books = found("book");
    expect(books.indexOf("📖")).toBeLessThan(books.indexOf("📘"));
  });

  it("needs every word typed to match", () => {
    expect(found("blue book")).toEqual(["📘"]);
    expect(found("qqqqzzzz")).toEqual([]);
  });

  it("gives the start of the list when nothing is typed, up to the limit", () => {
    expect(found("   ", 5)).toEqual(entries.slice(0, 5).map((each) => each.emoji));
  });
});

describe("recently used emojis", () => {
  it("puts the newest first, without repeats, and keeps at most sixteen", () => {
    expect(rememberEmoji(["🎨", "📘"], "📘")).toEqual(["📘", "🎨"]);
    const many = Array.from({ length: 16 }, (_, index) => String(index));
    expect(rememberEmoji(many, "🚀")).toHaveLength(16);
    expect(rememberEmoji(many, "🚀")[0]).toBe("🚀");
  });
});

describe("moving through the grid with the arrow keys", () => {
  it("moves by one sideways and by a row up and down, and stays inside the list", () => {
    expect(gridStep(0, "ArrowRight", 8, 20)).toBe(1);
    expect(gridStep(3, "ArrowDown", 8, 20)).toBe(11);
    expect(gridStep(15, "ArrowDown", 8, 20)).toBe(15);
    expect(gridStep(0, "ArrowLeft", 8, 20)).toBe(0);
    expect(gridStep(-1, "ArrowDown", 8, 20)).toBe(0);
    expect(gridStep(0, "ArrowDown", 8, 0)).toBe(-1);
  });
});
