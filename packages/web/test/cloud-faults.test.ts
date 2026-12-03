import { describe, expect, it } from "vitest";
import { EVERYTHING_OFFERED } from "@catervas/core";
import { OWNER_ONLY, SIGN_OUT_ADDRESS, jobsHowTheyRun, ownerOnly, startWords, terminalRefusal } from "../src/cloudWords";

// Faults D1, D2, D4 and D5 from the complete test of the cloud on staging, 21 November 2026 (rows 1.8, 2.6).
// Each is fixed where the host runs the agents, and each test checks that a person's own computer keeps its words.
const cloud = { hostedAgents: true };

describe("the start screen where agents run in the cloud (D1)", () => {
  it("says the agents run in the cloud and that Catervas provides no AI model", () => {
    const words = startWords(cloud, 1, "Staging trial", "My first workspace", false);
    expect(words.lead).toBe("Catervas gives every project you work on its own workspace, with its own AI agent. Each workspace keeps its own connections, skills and files in the cloud, and nothing from one project reaches another.");
    expect(words.heading).toBe("Start your first agent");
    expect(words.body).toContain("to the workspace “Staging trial”");
    expect(words.body).toContain("Catervas provides no AI model");
    expect(words.body).toContain("workspace's own model key");
    expect(words.installed).toBe("Ready to use in the cloud.");
    const all = Object.values(words).join(" ");
    expect(all).not.toMatch(/your own computer|this computer|this machine|AI account next/);
    // With no workspace yet, the new one is named.
    expect(startWords(cloud, 1, null, "My first workspace", false).body).toContain("a new workspace called “My first workspace”");
  });

  it("keeps the words of a person's own computer", () => {
    const words = startWords(EVERYTHING_OFFERED, 2, null, "My first workspace", false);
    expect(words.lead).toContain("on your own computer");
    expect(words.body).toContain("Catervas found the programs below on this computer");
    expect(words.installed).toBe("Installed on this machine.");
    expect(startWords(EVERYTHING_OFFERED, 0, null, "W", false).heading).toBe("No agent program found yet");
    expect(startWords(EVERYTHING_OFFERED, 1, null, "W", true).heading).toBe("Agent programs on this computer");
  });

  it("does not say that Catervas must be running for a job, where the host is always running", () => {
    expect(jobsHowTheyRun(cloud, "Africa/Cairo")).toBe(
      "A job that is switched on wakes up at its time, in the time zone Africa/Cairo, and wakes its agent if the agent is asleep. Nothing of yours has to be running then.",
    );
    expect(jobsHowTheyRun(EVERYTHING_OFFERED, "Africa/Cairo")).toContain("Catervas must be running then");
    expect(jobsHowTheyRun(EVERYTHING_OFFERED, "Africa/Cairo")).toContain("this computer's time zone (Africa/Cairo)");
  });
});

describe("signing out (D2)", () => {
  it("is offered only where the host has a sign-in in front of it, at that sign-in's own address", () => {
    expect(EVERYTHING_OFFERED.signOut).toBe(false);
    expect(SIGN_OUT_ADDRESS).toBe("/cdn-cgi/access/logout");
  });
});

describe("what only an Owner may do, for a Member (D4, D5)", () => {
  it("says who may open a terminal instead of trying, and only for an agent in the cloud", () => {
    expect(terminalRefusal({ name: "Ada", asleep: true }, "member")).toBe(OWNER_ONLY.terminal("Ada"));
    expect(terminalRefusal({ name: "Ada", asleep: true }, "member")).toMatch(/^Only an Owner of this workspace can open a terminal/);
    expect(terminalRefusal({ name: "Ada", asleep: false }, "member")).toMatch(/^Only an Owner/);
    expect(terminalRefusal({ name: "Ada", asleep: true }, "owner")).toBeNull();
    // Until the workspace's people are read, nothing is refused here.
    expect(terminalRefusal({ name: "Ada", asleep: true }, undefined)).toBeNull();
    // An agent on a person's own computer has no Owners and Members.
    expect(terminalRefusal({ name: "Ada" }, "member")).toBeNull();
  });

  it("tells a Member that only an Owner changes the goal and the board's settings", () => {
    expect(ownerOnly("goal", "member")).toBe("Only an Owner of this workspace can change the goal.");
    expect(ownerOnly("board", "member")).toBe("Only an Owner of this workspace can change the board's settings.");
    expect(ownerOnly("goal", "owner")).toBeNull();
    expect(ownerOnly("board", undefined)).toBeNull();
    expect(ownerOnly("board", null)).toBeNull();
  });
});
