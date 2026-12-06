import { describe, expect, it } from "vitest";
import { MEMBER_REACH } from "../src/people";

// Gap 9 of the cloud audit: a Member reaches the Owners' connections through an agent, and nothing said so.
describe("what the Members tab says a Member can reach", () => {
  it("warns with a signal word, the command first, and names the connections and GitHub", () => {
    expect(MEMBER_REACH.startsWith("Caution: Add as Members only people")).toBe(true);
    expect(MEMBER_REACH).toContain("connections and GitHub account");
    expect(MEMBER_REACH).toContain("and approve it");
  });
});
