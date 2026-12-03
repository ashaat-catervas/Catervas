import { describe, expect, it } from "vitest";
import { draftKey, hasDrafts, keepDraft, readDraft } from "../src/drafts.js";

describe("unsaved writing in Settings", () => {
  it("is kept by agent and by what it is, and forgotten when saved", () => {
    const key = draftKey("ag_1", "file:instructions");
    expect(readDraft(key)).toBeNull();
    keepDraft(key, "You look after billing.");
    expect(readDraft(key)).toBe("You look after billing.");
    expect(hasDrafts("ag_1")).toBe(true);
    expect(hasDrafts("ag_2")).toBe(false);
    keepDraft(key, null);
    expect(readDraft(key)).toBeNull();
    expect(hasDrafts("ag_1")).toBe(false);
  });
});
