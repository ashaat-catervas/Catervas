import { describe, expect, it } from "vitest";
import type { StoredEvent } from "@catervas/core";
import { mergeEvents } from "../src/history";

const event = (seq: number, sessionId = "s1"): StoredEvent => ({
  seq,
  sessionId,
  ts: seq,
  event: { type: "message.delta", role: "assistant", text: `${seq}` },
});
const seqs = (events: StoredEvent[]) => events.map((stored) => stored.seq);

describe("putting a fetched part of a conversation among the events held", () => {
  it("puts earlier turns before what is held", () => {
    expect(seqs(mergeEvents([event(7), event(8)], [event(3), event(4)]))).toEqual([3, 4, 7, 8]);
  });

  it("keeps an event once when it also arrived live", () => {
    expect(seqs(mergeEvents([event(5), event(6)], [event(4), event(5), event(6)]))).toEqual([4, 5, 6]);
  });

  it("keeps the events of other conversations in their place", () => {
    const known = [event(2, "s2"), event(6, "s2"), event(9)];
    expect(seqs(mergeEvents(known, [event(4), event(5)]))).toEqual([2, 4, 5, 6, 9]);
  });

  it("changes nothing when the part is empty", () => {
    const known = [event(1)];
    expect(mergeEvents(known, [])).toBe(known);
  });
});
