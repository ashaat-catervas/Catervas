import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AgentName, CreateAgentInput, CreateGroupInput, GroupName, NOT_UNDERSTOOD, refusalSentence } from "../src/index.js";

const sentence = (schema: z.ZodType, value: unknown): string | null => {
  const result = schema.safeParse(value);
  return result.success ? null : refusalSentence(result.error.issues);
};

describe("the sentence a person is shown for a refused request", () => {
  it("is the rule's own sentence when the rule has one", () => {
    expect(sentence(CreateGroupInput, { name: "<b>bold</b>" })).toMatch(/^Use letters, digits, spaces and/);
    expect(sentence(CreateAgentInput, { name: "a/b", harness: { id: "fake" } })).toBe(
      "Use letters, digits, spaces, dots and dashes.",
    );
    expect(sentence(CreateGroupInput, { name: "" })).toBe("Give the workspace a name.");
    expect(sentence(AgentName, "x".repeat(65))).toBe("A name can be 64 characters long at most.");
  });

  it("is the general sentence when only the checking library has words for it", () => {
    // What the library says by itself is written for programmers, so none of it is passed on.
    const Shape = z.object({ count: z.number().min(1), kind: z.enum(["a", "b"]), tag: z.string().regex(/^x/) }).strict();
    const failed = Shape.safeParse({ count: "three", kind: "c", tag: "y", extra: true });
    expect(failed.success).toBe(false);
    if (failed.success) return;
    expect(failed.error.issues.length).toBeGreaterThanOrEqual(4);
    expect(refusalSentence(failed.error.issues)).toBe(NOT_UNDERSTOOD);
    expect(sentence(z.string().min(3), "ab")).toBe(NOT_UNDERSTOOD);
    expect(refusalSentence([])).toBe(NOT_UNDERSTOOD);
  });

  it("passes over the library's words to reach a rule's sentence further on", () => {
    expect(sentence(CreateAgentInput, { name: "a/b", harness: 7 })).toBe("Use letters, digits, spaces, dots and dashes.");
  });
});

describe("names", () => {
  it("allow letters of any language, with the marks written onto them", () => {
    // Hindi and Thai write vowels as marks on a letter. These were refused before.
    for (const name of ["हिन्दी", "ภาษาไทย", "Zoë", "Zoë", "مرحبا بالعالم-2", "bot_01", "Ana.Maria"]) {
      expect(AgentName.safeParse(name).success, name).toBe(true);
      expect(GroupName.safeParse(name).success, name).toBe(true);
    }
  });

  it("allow ordinary punctuation in a workspace's name, and not in an agent's", () => {
    for (const name of ["R&D", "Sales (EU)", "O'Brien, Ltd"]) {
      expect(GroupName.safeParse(name).success, name).toBe(true);
      expect(AgentName.safeParse(name).success, name).toBe(false);
    }
  });

  it("refuse whatever could end a quotation, begin markup or name a path", () => {
    const bad = ['a"b', "a<b", "a>b", "a`b", "a\\b", "a/b", "a$b", "a{b}", "a;b", "a\nb", "a\u0000b", "a=b", "a%b", "a#b", "a:b", "a|b", "a*b", "(x)", "&co", "'x", " x", "́a", ""];
    for (const name of bad) {
      expect(GroupName.safeParse(name).success, JSON.stringify(name)).toBe(false);
      expect(AgentName.safeParse(name).success, JSON.stringify(name)).toBe(false);
    }
  });
});
