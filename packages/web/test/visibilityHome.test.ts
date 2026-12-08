import { describe, expect, it } from "vitest";
import { suggestionsFor, visibilityAgent, visibilityMessage } from "../src/VisibilityHome";
import type { Fix } from "../src/VisibilityFixes";

/*
 * The top of Visibility's dashboard (owner, 7 December 2026): a message box to the workspace's own agent, with
 * suggestions taken from the workspace's numbers.
 */

const fix = (title: string, kind: Fix["kind"] = "near-first-page", state: Fix["state"] = "new"): Fix => ({
  id: `fix_${title}`,
  kind,
  siteUrl: null,
  subject: title,
  title,
  why: "Position 9.",
  evidence: {},
  score: 50,
  state,
  changedAt: null,
  changedBy: null,
  old: false,
});

describe("Visibility's message box", () => {
  it("writes to the oldest agent that the person talks to, never to one that only runs jobs", () => {
    const agents = [
      { id: "a", jobsOnly: true },
      { id: "b", jobsOnly: false },
      { id: "c", jobsOnly: false },
    ] as Parameters<typeof visibilityAgent>[0];
    expect(visibilityAgent(agents)?.id).toBe("b");
    expect(visibilityAgent([agents[0]!])).toBeNull();
  });

  it("tells the agent where the message came from, after the person's words", () => {
    expect(visibilityMessage("Why did clicks fall?")).toMatch(/^Why did clicks fall\?\n\n\(Sent from Visibility\..*read_visibility/);
  });

  it("suggests the best open fix first, and a check of AI answers only with the person's OpenRouter", () => {
    const withAi = suggestionsFor({ fixes: [fix("Get /menu into Google"), fix("Link chance", "link-chance")], openRouter: true, brand: true, googleSites: 1 });
    expect(withAi.map((each) => each.label)).toEqual(["Fix: Get /menu into Google", "Check if AI assistants name us", "Set up a weekly SEO and AEO job"]);
    expect(withAi[0]!.message).toContain("Position 9.");
    // Without OpenRouter, the agent improves Google results instead; without a brand, describing it comes first.
    const without = suggestionsFor({ fixes: [], openRouter: false, brand: false, googleSites: 1 });
    expect(without.map((each) => each.label)).toEqual(["Describe our brand and competitors", "Improve our Google results", "Set up a weekly SEO and AEO job", "Explain this week's numbers"]);
    // Done and rejected fixes are not suggested.
    expect(suggestionsFor({ fixes: [fix("Old", "indexing", "shipped")], openRouter: null, brand: true, googleSites: 0 }).map((each) => each.label)).toEqual(["Set up a weekly SEO and AEO job"]);
  });
});
