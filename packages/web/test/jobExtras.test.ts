import { describe, expect, it } from "vitest";
import type { AgentView, JobDetail } from "@catervas/daemon";
import { modelChoices, offered } from "../src/JobExtras";
import { draftOf, sameDraft, type DraftSource } from "../src/jobEdit";

const source: DraftSource = {
  name: "Research",
  schedule: { days: [1], time: "09:00" },
  agent: { id: "ag_1" },
  effort: "low",
  steps: [{ key: "look", kind: "task", title: "Look", instructions: "Look." }],
};

describe("a job's own model, connectors and skills on the job screen", () => {
  it("reads a job from before jobs had them as having none, and tells a change to them apart", () => {
    const draft = draftOf(source);
    expect(draft).toMatchObject({ model: null, connectors: [], skills: [] });
    expect(sameDraft(draft, { ...draft, model: "large" })).toBe(false);
    expect(sameDraft(draft, { ...draft, connectors: ["search"] })).toBe(false);
    expect(sameDraft(draft, { ...draft, skills: ["hunting"] })).toBe(false);
    expect(draftOf({ ...source, model: "large", connectors: ["search"], skills: ["hunting"] })).toMatchObject({ model: "large", connectors: ["search"], skills: ["hunting"] });
  });

  it("offers the models the job heard of, or else those the agent's last conversation listed", () => {
    const agent = { options: [{ id: "model", name: "Model", category: "model", value: "small", description: null, choices: [{ value: "small", name: "Small", description: null }, { value: "large", name: "", description: null }] }] } as unknown as AgentView;
    expect(modelChoices(null, agent)).toEqual([{ value: "small", label: "Small" }, { value: "large", label: "large" }]);
    expect(modelChoices({ models: [{ value: "x", label: "X" }] } as JobDetail, agent)).toEqual([{ value: "x", label: "X" }]);
    expect(modelChoices(null, undefined)).toEqual([]);
  });

  it("offers from the shelf only what the job does not have, and never a connector signed in through the browser", () => {
    const shelf = { connectors: [{ name: "search", signIn: false }, { name: "notes", signIn: true }, { name: "fetch", signIn: false }], skills: [{ name: "a" }, { name: "b" }] };
    expect(offered(shelf, { connectors: ["search"], skills: ["b"] })).toEqual({ connectors: ["fetch"], skills: ["a"] });
  });
});
