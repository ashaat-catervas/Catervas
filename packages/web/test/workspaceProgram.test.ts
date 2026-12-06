import { describe, expect, it } from "vitest";
import type { HarnessView } from "@catervas/daemon";
import { defaultWorkspaceProgram, workspacePrograms } from "../src/workspaceProgram";
import { programFor } from "../src/WorkspaceProgram";

const harness = (id: string, installed = true, supported = true) => ({ id, name: id, installed, supported }) as HarnessView;
const agent = (id: string, createdAt: number, jobsOnly = false) => ({ harness: { id }, createdAt, jobsOnly }) as never;

describe("the program of a new workspace's agent", () => {
  const harnesses = [harness("claude-code"), harness("codex"), harness("hermes", false), harness("openclaw", true, false)];

  it("offers only the programs installed and supported here", () => {
    expect(workspacePrograms(harnesses).map((each) => each.id)).toEqual(["claude-code", "codex"]);
  });

  it("offers first the program of the most recent agent the person talks to", () => {
    expect(defaultWorkspaceProgram([agent("claude-code", 1), agent("codex", 2), agent("claude-code", 3, true)], harnesses)).toBe("codex");
  });

  it("offers Goose, then the first usable program, when the most recent one cannot be used", () => {
    expect(defaultWorkspaceProgram([agent("hermes", 5)], [harness("claude-code"), harness("goose")])).toBe("goose");
    expect(defaultWorkspaceProgram([agent("hermes", 5)], harnesses)).toBe("claude-code");
    expect(defaultWorkspaceProgram([], [harness("codex")])).toBe("codex");
    expect(defaultWorkspaceProgram([], [harness("codex", false)])).toBeNull();
  });

  it("makes no agent when the person chose none", () => {
    expect(programFor("none")).toEqual({ withAgent: false });
    expect(programFor("codex")).toEqual({ withAgent: true, program: "codex" });
  });
});
