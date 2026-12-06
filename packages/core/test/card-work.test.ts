import { describe, expect, it } from "vitest";
import { cardWorkState, pullRequestsIn, type CardWorkFacts } from "../src/card-work.js";

const quiet: CardWorkFacts = { hasConversation: true, asking: false, busy: false, agentFailed: false, lastEnd: "done", cardDone: false };

describe("what a card says its agent does", () => {
  it("puts a question for the person first, then work under way, then the finished column, then trouble", () => {
    expect(cardWorkState({ ...quiet, asking: true, busy: true, cardDone: true })).toBe("waiting");
    expect(cardWorkState({ ...quiet, busy: true, cardDone: true })).toBe("working");
    expect(cardWorkState({ ...quiet, cardDone: true, lastEnd: "error" })).toBe("finished");
    expect(cardWorkState({ ...quiet, lastEnd: "error" })).toBe("stuck");
    expect(cardWorkState({ ...quiet, lastEnd: "limit" })).toBe("stuck");
    expect(cardWorkState({ ...quiet, agentFailed: true })).toBe("stuck");
    expect(cardWorkState(quiet)).toBe("idle");
  });

  it("does not call a reply the person stopped stuck", () => {
    expect(cardWorkState({ ...quiet, lastEnd: "cancelled" })).toBe("idle");
  });

  it("says not started without a conversation, unless the card is finished", () => {
    expect(cardWorkState({ ...quiet, hasConversation: false, asking: true, busy: true })).toBe("not-started");
    expect(cardWorkState({ ...quiet, hasConversation: false, cardDone: true })).toBe("finished");
  });

  it("finds GitHub pull requests in a text, each once, and nothing else", () => {
    const text = "See https://github.com/acme/shop/pull/12, then https://github.com/acme/shop/pull/12 and https://github.com/acme/shop/issues/3 or https://gitlab.com/a/b/pull/1.";
    expect(pullRequestsIn(text)).toEqual(["https://github.com/acme/shop/pull/12"]);
  });
});
