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

  it("keeps the kind and the checklist when the page reloads during the GitHub part", () => {
    const page = source("FirstUse.tsx");
    expect(page).toMatch(/useState<FirstUseChoice \| null>\(firstUse\?\.use \?\? null\)/);
    expect(page).toMatch(/await store\.changeFirstUse\(\{ asked: true \}, \{ keepAsking: github !== null \}\)/);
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

  it("is about one workspace, the person's oldest, whether or not it has an agent", () => {
    expect(checklistWorkspace({ groups: [] })).toBeNull();
    const a = { ...group("a", []), createdAt: 1 } as GroupView;
    const b = { ...group("b", ["x"]), createdAt: 2 } as GroupView;
    // A newer workspace with an agent no longer takes the checklist away from the first one (QA, 7 December 2026).
    expect(checklistWorkspace({ groups: [b, a] })?.id).toBe("a");
  });

  it("can be finished in the cloud: the repository step opens the workspace's GitHub window and ticks with it", () => {
    const g = group("g", []);
    const before = stepsFor("software", seen({ groups: [g], workspaceGitHub: true }));
    const repo = before.find((step) => step.id === "repository")!;
    expect(repo.button?.action).toEqual({ kind: "github", groupId: "g" });
    expect(repo.done).toBe(false);
    const after = stepsFor("software", seen({ groups: [g], workspaceGitHub: true, firstUse: firstUse({ ticks: { github: 1 } }) }));
    expect(after.find((step) => step.id === "repository")!.done).toBe(true);
  });

  it("tells a person in the cloud how an agent signs in there, not through a terminal", () => {
    const cloud = stepsFor("software", seen({ groups: [group("g", [])], workspaceGitHub: true }));
    expect(cloud.find((step) => step.id === "sign-in")!.explain).not.toMatch(/Terminal/);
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
