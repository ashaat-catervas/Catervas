import { describe, expect, it } from "vitest";
import { cardTileMark, cardWorkHint, cardWorkStatus, pullRequestName, stepsDone } from "../src/cardWork";

describe("the agent's work on a card, in words", () => {
  it("names each state, with the dot it shows", () => {
    expect(cardWorkStatus("waiting")).toMatchObject({ label: "Waiting for your answer", tone: "wait" });
    expect(cardWorkStatus("working")).toMatchObject({ label: "Working on it", tone: "work", pulse: true });
    expect(cardWorkStatus("stuck").tone).toBe("fail");
    expect(cardWorkStatus("finished").tone).toBe("run");
  });

  it("tells the person what to do only where there is something to do", () => {
    const work = { agent: { id: "ag_1", name: "Ada" }, sessionId: "s", steps: [], pullRequest: null, lastActive: null };
    expect(cardWorkHint({ ...work, state: "waiting" })).toContain("Waiting on you");
    expect(cardWorkHint({ ...work, state: "working" })).toBeNull();
  });

  it("counts the steps done, and shortens a pull request's address", () => {
    expect(stepsDone([])).toBeNull();
    expect(stepsDone([{ text: "a", status: "done" }, { text: "b", status: "pending" }])).toBe("1 of 2 steps done");
    expect(pullRequestName("https://github.com/acme/shop/pull/12")).toBe("acme/shop #12");
  });
});

describe("the mark on a card's tile", () => {
  it("shows only work under way, a question for the person and a stuck card, in short words", () => {
    expect(cardTileMark("working")).toMatchObject({ label: "Working", tone: "work", pulse: true });
    expect(cardTileMark("waiting")).toMatchObject({ label: "Waiting for you", tone: "wait" });
    expect(cardTileMark("stuck")).toMatchObject({ label: "Stuck", tone: "fail" });
    for (const state of ["idle", "finished", "not-started", undefined] as const) expect(cardTileMark(state)).toBeNull();
  });
});
