import { describe, expect, it } from "vitest";
import { workspaceKeyWords } from "../src/cloudWords";
import { openQuestion } from "../src/needsYou";
import { CLOUD_ACCESS_WORDS } from "../src/Settings";

// The small points of the parity check on staging, 22 November (page "Cloud and local: what is still different").
describe("small points from the cloud parity check", () => {
  it("opens the conversation that holds the question before its agent, so the question shows", () => {
    const did: string[] = [];
    openQuestion("ag_1", "ses_9", (agent, session) => did.push(`select ${agent} ${session}`), (agent) => did.push(`open ${agent}`));
    expect(did).toEqual(["select ag_1 ses_9", "open ag_1"]);
    // A question with no conversation of its own opens the agent as before.
    did.length = 0;
    openQuestion("ag_1", null, () => did.push("select"), (agent) => did.push(`open ${agent}`));
    expect(did).toEqual(["open ag_1"]);
  });

  it("says that a cloud agent's skills are added one at a time on its Skills tab, as well as with an ecosystem", () => {
    expect(CLOUD_ACCESS_WORDS).toContain("one at a time on its own Skills tab");
    expect(CLOUD_ACCESS_WORDS).not.toMatch(/Its skills come with an ecosystem/);
  });

  it("says that a workspace's subscription token is not counted against the spending limit", () => {
    expect(workspaceKeyWords("Ann", "subscription-token")).toMatch(/not counted/);
    expect(workspaceKeyWords("Ann", "subscription-token")).not.toMatch(/is counted against/);
    expect(workspaceKeyWords("Ann", "api-key")).toMatch(/counted against the workspace's spending limit/);
    expect(workspaceKeyWords("Ann", undefined)).toMatch(/counted against the workspace's spending limit/);
  });
});
