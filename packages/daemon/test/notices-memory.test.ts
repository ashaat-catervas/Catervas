import { describe, expect, it } from "vitest";
import type { StoredEvent } from "@catervas/core";
import { turnNews } from "../src/notices.js";

/*
 * The tests that a notice engine whose memory is cleared carries on where the
 * last one stopped, and that a hand-over repeated after a restart reaches the
 * agent once, are in `hosts/notices.ts`, so that every host runs them. The Node
 * host runs them in `node-host.test.ts`.
 */

describe("what the notice engine is told", () => {
  const stored = (event: StoredEvent["event"], sessionId: string | null = "ses_1"): StoredEvent => ({ seq: 1, at: 0, sessionId, event }) as StoredEvent;

  it("is only that a reply began, ended or waits for a person", () => {
    expect(turnNews(stored({ type: "turn.start" }))).toEqual({ kind: "began", sessionId: "ses_1" });
    expect(turnNews(stored({ type: "turn.end", reason: "cancelled" }))).toEqual({ kind: "ended", sessionId: "ses_1", reason: "cancelled" });
    expect(turnNews(stored({ type: "permission.request", id: "p1", tool: "write", toolKind: "edit", options: [] } as never))).toEqual({
      kind: "asking",
      sessionId: "ses_1",
    });
    expect(turnNews(stored({ type: "message.delta", role: "assistant", text: "hello" } as never))).toBeNull();
    expect(turnNews(stored({ type: "error", message: "no" }))).toBeNull();
    // A reply belongs to a conversation; one with none says nothing.
    expect(turnNews(stored({ type: "turn.start" }, null))).toBeNull();
  });
});
