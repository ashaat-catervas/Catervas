import { describe, expect, it } from "vitest";
import type { AgentView, FirstUseView, GroupView, JobStatus } from "@catervas/daemon";
import {
  CHOICES,
  checklistShown,
  choiceForWords,
  newlyDone,
  offerSuggestion,
  stepsFor,
  takeSuggestion,
  type Seen,
} from "../src/firstUse.js";

function firstUse(overrides: Partial<FirstUseView> = {}): FirstUseView {
  return { use: "explore", words: null, asked: true, hidden: false, ticks: {}, replies: {}, ...overrides };
}

function agent(id: string, groupId: string | null, overrides: Record<string, unknown> = {}): AgentView {
  return {
    id,
    name: id,
    group: groupId ? { id: groupId, name: groupId } : null,
    account: { saved: null, hasKey: false },
    connectors: [],
    repositories: [],
    ...overrides,
  } as unknown as AgentView;
}

function group(id: string, members: string[], overrides: Record<string, unknown> = {}): GroupView {
  return { id, name: id, members, github: null, connectors: [], items: [], ...overrides } as unknown as GroupView;
}

function seen(overrides: Partial<Seen> = {}): Seen {
  return { agents: [], groups: [], jobStatuses: [], firstUse: firstUse(), ...overrides };
}

const doneIds = (steps: ReturnType<typeof stepsFor>) => steps.filter((step) => step.done).map((step) => step.id);

describe("the first-use choices", () => {
  // The choice of a small team of agents went when a workspace came to hold one agent you talk to (26 November 2026).
  it("offers the five uses, in their order", () => {
    expect(CHOICES.map((choice) => choice.id)).toEqual(["writing", "tools", "schedule", "software", "explore"]);
  });

  it("picks the closest checklist for words typed instead", () => {
    expect(choiceForWords("Every morning, check my email")).toBe("schedule");
    expect(choiceForWords("help me answer customer emails faster")).toBe("tools");
    expect(choiceForWords("fix bugs in my website")).toBe("software");
    expect(choiceForWords("I want a team of agents")).toBe("explore");
    expect(choiceForWords("summaries of research papers")).toBe("writing");
    expect(choiceForWords("no idea yet")).toBe("explore");
  });
});

describe("the checklist", () => {
  it("starts every use with a workspace, an agent in it and a sign-in", () => {
    for (const choice of CHOICES) {
      const ids = stepsFor(choice.id, seen()).map((step) => step.id);
      expect(ids).toContain("workspace");
      expect(ids.indexOf("agent")).toBeLessThan(ids.indexOf("sign-in"));
      // Six steps at most until 2026-11-22, when the owner asked the checklist to also show the new layout's
      // Waiting on you; the longest checklist, for software, now has seven.
      expect(ids.length).toBeLessThanOrEqual(7);
    }
  });

  it("shows every newcomer where agents ask them, after the sign-in", () => {
    for (const choice of CHOICES) {
      const steps = stepsFor(choice.id, seen());
      const ids = steps.map((step) => step.id);
      expect(ids.indexOf("waiting-on-you")).toBe(ids.indexOf("sign-in") + 1);
      expect(steps.find((step) => step.id === "waiting-on-you")?.button?.action).toEqual({ kind: "waiting" });
    }
  });

  it("offers to make the workspace under the name that suits the use", () => {
    const [first] = stepsFor("writing", seen());
    expect(first!.button?.action).toEqual({ kind: "make-workspace", name: "Research" });
  });

  it("does not count an agent outside any workspace", () => {
    const steps = stepsFor("explore", seen({ agents: [agent("loose", null)], groups: [group("g", [])] }));
    expect(doneIds(steps)).toEqual(["workspace"]);
  });

  it("counts an agent as signed in with a saved account, its own key, or once it has replied", () => {
    const g = group("g", ["a"]);
    const saved = agent("a", "g", { account: { saved: { id: "acc" }, hasKey: false } });
    expect(doneIds(stepsFor("explore", seen({ agents: [saved], groups: [g] })))).toContain("sign-in");
    const keyed = agent("a", "g", { account: { saved: null, hasKey: true } });
    expect(doneIds(stepsFor("explore", seen({ agents: [keyed], groups: [g] })))).toContain("sign-in");
    const plain = agent("a", "g");
    expect(doneIds(stepsFor("explore", seen({ agents: [plain], groups: [g] })))).not.toContain("sign-in");
    const replied = seen({ agents: [plain], groups: [g], firstUse: firstUse({ replies: { a: 5 } }) });
    expect(doneIds(stepsFor("explore", replied))).toEqual(["workspace", "agent", "sign-in", "hello"]);
  });

  it("points the sign-in button at the agent that still needs it", () => {
    const steps = stepsFor("explore", seen({ agents: [agent("a", "g")], groups: [group("g", ["a"])] }));
    expect(steps.find((step) => step.id === "sign-in")!.button?.action).toEqual({ kind: "sign-in", agentId: "a" });
  });

  it("asks for one agent, and offers no second one once the workspace has it", () => {
    const empty = stepsFor("explore", seen({ groups: [group("g", [])] }));
    expect(empty.find((step) => step.id === "agent")).toMatchObject({
      title: "Add an agent to it",
      done: false,
      button: { label: "Add an agent", action: { kind: "add-agent", groupId: "g" } },
    });
    const signed = { account: { saved: { id: "acc" }, hasKey: false } };
    for (const choice of CHOICES) {
      const steps = stepsFor(choice.id, seen({ agents: [agent("a", "g", signed)], groups: [group("g", ["a"])] }));
      expect(steps.find((step) => step.id === "agent")).toMatchObject({ done: true, button: null });
      expect(doneIds(steps)).toContain("sign-in");
    }
  });

  it("counts only a reply after the account was connected as the first task with it", () => {
    const g = group("g", ["a"]);
    const connected = agent("a", "g", { connectors: [{ name: "gmail" }], account: { saved: { id: "acc" }, hasKey: false } });
    const before = seen({ agents: [connected], groups: [g], firstUse: firstUse({ use: "tools", ticks: { connect: 100 }, replies: { a: 50 } }) });
    expect(doneIds(stepsFor("tools", before))).not.toContain("first-task");
    const after = seen({ agents: [connected], groups: [g], firstUse: firstUse({ use: "tools", ticks: { connect: 100 }, replies: { a: 150 } }) });
    expect(doneIds(stepsFor("tools", after))).toContain("first-task");
  });

  it("ticks a job once one exists and its run once a run has finished", () => {
    const g = group("g", ["a"]);
    const job = { groupId: "g", last: null } as unknown as JobStatus;
    const ran = { groupId: "g", last: { state: "done" } } as unknown as JobStatus;
    expect(doneIds(stepsFor("schedule", seen({ groups: [g], jobStatuses: [job] })))).toContain("job");
    expect(doneIds(stepsFor("schedule", seen({ groups: [g], jobStatuses: [job] })))).not.toContain("run");
    expect(doneIds(stepsFor("schedule", seen({ groups: [g], jobStatuses: [ran] })))).toContain("run");
  });

  it("only counts a page an agent made, and offers to open it", () => {
    const own = group("g", ["a"], { items: [{ id: "p1", kind: "page", updatedBy: null }] });
    expect(doneIds(stepsFor("writing", seen({ groups: [own] })))).not.toContain("page");
    const written = group("g", ["a"], { items: [{ id: "p2", kind: "page", updatedBy: "a" }] });
    const steps = stepsFor("writing", seen({ groups: [written] }));
    expect(doneIds(steps)).toContain("page");
    expect(steps.find((step) => step.id === "open-page")!.button?.action).toEqual({ kind: "open-page", groupId: "g", itemId: "p2" });
  });

  it("keeps a step ticked once it was seen done, and says which steps are new", () => {
    const fu = firstUse({ ticks: { workspace: 1 } });
    const steps = stepsFor("explore", seen({ firstUse: fu }));
    expect(doneIds(steps)).toEqual(["workspace"]);
    const g = group("g", ["a"]);
    const now = stepsFor("explore", seen({ agents: [agent("a", "g")], groups: [g], firstUse: fu }));
    expect(newlyDone(now, fu)).toEqual(["agent"]);
  });

  it("is shown only with an answer and while it is not hidden", () => {
    expect(checklistShown(null)).toBe(false);
    expect(checklistShown(firstUse({ use: null }))).toBe(false);
    expect(checklistShown(firstUse({ hidden: true }))).toBe(false);
    expect(checklistShown(firstUse())).toBe(true);
  });
});

describe("a suggested request", () => {
  it("is taken once by the agent's message box", () => {
    offerSuggestion("a", "Hello!");
    expect(takeSuggestion("b")).toBeNull();
    expect(takeSuggestion("a")).toBe("Hello!");
    expect(takeSuggestion("a")).toBeNull();
  });
});
