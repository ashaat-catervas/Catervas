import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { FirstUseView, GroupView } from "@catervas/daemon";
import { checklistChosen, checklistWorkspace, stepsFor, type Seen } from "../src/firstUse.js";
import { CHECKLIST_WORDS } from "../src/FirstUse";
import { gitHubWay } from "../src/GitHubConnect";

// The owner's faults of 6 December 2026 in Catervas Cloud: the welcome page offered agents in two places and a GitHub
// step with no button, the checklist lived on that page instead of the workspace's Home, and a hidden checklist could
// not be brought back, because the cloud has no Settings page.
const source = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");

function firstUse(overrides: Partial<FirstUseView> = {}): FirstUseView {
  return { use: "software", words: null, asked: true, hidden: false, ticks: {}, replies: {}, ...overrides };
}
function group(id: string, members: string[]): GroupView {
  return { id, name: id, members, github: null, connectors: [], items: [] } as unknown as GroupView;
}
function seen(overrides: Partial<Seen> = {}): Seen {
  return { agents: [], groups: [], jobStatuses: [], firstUse: firstUse(), ...overrides };
}

describe("the start page", () => {
  it("signs the workspace in to GitHub on the start page, by the way this host offers", () => {
    expect(gitHubWay({ github: true, hostedAgents: false })).toBe("computer");
    expect(gitHubWay({ github: false, hostedAgents: true })).toBe("cloud");
    expect(gitHubWay({ github: false, hostedAgents: false })).toBeNull();
  });

  it("is shown to every person with no workspace, even one who answered before", () => {
    // The question no longer waits for "not asked yet": a person who answered or skipped before still has no workspace.
    expect(source("App.tsx")).toMatch(/\(noRail && mayMakeWorkspaces\(state\.me\)\) \|\| state\.askingFirstUse/);
  });
});

describe("the checklist", () => {
  it("lives on the workspace's Home only, not on the welcome page or the old Home", () => {
    expect(source("Welcome.tsx")).not.toMatch(/<Checklist\b/);
    expect(source("Home.tsx")).not.toMatch(/<Checklist\b/);
    expect(source("Groups.tsx")).toMatch(/<Checklist groupId=\{group\.id\} \/>/);
  });

  it("is about one workspace: the first one with an agent, or else the first one", () => {
    expect(checklistWorkspace({ groups: [] })).toBeNull();
    expect(checklistWorkspace({ groups: [group("a", []), group("b", ["x"])] })?.id).toBe("b");
    expect(checklistWorkspace({ groups: [group("a", []), group("b", [])] })?.id).toBe("a");
  });

  it("gives the GitHub step a button that signs the workspace in where it is, in every host", () => {
    const steps = stepsFor("software", seen({ groups: [group("g", [])] }));
    expect(steps.find((step) => step.id === "github")?.button?.action).toEqual({ kind: "github", groupId: "g" });
  });

  it("can be brought back after it was hidden, from the sidebar, and says so", () => {
    expect(checklistChosen(firstUse({ hidden: true }))).toBe(true);
    expect(checklistChosen(firstUse({ use: null }))).toBe(false);
    expect(CHECKLIST_WORDS.hidden).toMatch(/First steps/);
  });
});
