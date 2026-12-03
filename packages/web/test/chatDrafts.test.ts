import { describe, expect, it } from "vitest";
import { boxTextFor, chatDraftKey, DRAFT_DAYS, keepChatDraft, readChatDraft } from "../src/chatDrafts.js";

function memory() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe("an unsent chat message", () => {
  it("is kept for each conversation and forgotten when the box is emptied", () => {
    const storage = memory();
    const first = chatDraftKey("ag_1", "s_1");
    const other = chatDraftKey("ag_1", "s_2");
    keepChatDraft(first, "Fix the login page", storage);
    keepChatDraft(other, "Write the release notes", storage);
    expect(readChatDraft(first, storage)).toBe("Fix the login page");
    expect(readChatDraft(other, storage)).toBe("Write the release notes");
    expect(readChatDraft(chatDraftKey("ag_2", "s_1"), storage)).toBeNull();
    keepChatDraft(first, "", storage);
    expect(readChatDraft(first, storage)).toBeNull();
    keepChatDraft(other, "   ", storage);
    expect(storage.values.size).toBe(0);
  });

  it("has its own place for a conversation not started yet", () => {
    expect(chatDraftKey("ag_1", null)).not.toBe(chatDraftKey("ag_2", null));
    expect(chatDraftKey("ag_1", null)).not.toBe(chatDraftKey("ag_1", "s_1"));
  });

  it("is forgotten after a month untouched", () => {
    const storage = memory();
    const day = 24 * 60 * 60 * 1000;
    keepChatDraft("old", "Old words", storage, 0);
    expect(readChatDraft("old", storage, DRAFT_DAYS * day)).toBe("Old words");
    expect(readChatDraft("old", storage, (DRAFT_DAYS + 1) * day)).toBeNull();
    keepChatDraft("new", "New words", storage, (DRAFT_DAYS + 1) * day);
    expect(Object.keys(JSON.parse(storage.values.get("catervas.chat-drafts")!))).toEqual(["new"]);
  });

  it("survives storage that is broken or blocked", () => {
    const storage = memory();
    storage.values.set("catervas.chat-drafts", "not json");
    expect(readChatDraft("a", storage)).toBeNull();
    keepChatDraft("a", "Words", storage);
    expect(readChatDraft("a", storage)).toBe("Words");
    const full = { ...memory(), setItem: () => { throw new Error("full"); } };
    expect(() => keepChatDraft("a", "Words", full)).not.toThrow();
    expect(readChatDraft("a", null)).toBeNull();
    expect(() => keepChatDraft("a", "Words", null)).not.toThrow();
  });

  it("never carries one conversation's words into another", () => {
    const drafts: Record<string, string> = { b: "Words for B" };
    const read = (key: string) => drafts[key] ?? null;
    const inA = { key: "a", text: "Words for A" };
    expect(boxTextFor(inA, "a", read)).toBe(inA);
    expect(boxTextFor(inA, "b", read)).toEqual({ key: "b", text: "Words for B" });
    expect(boxTextFor(inA, "c", read)).toEqual({ key: "c", text: "" });
  });
});
