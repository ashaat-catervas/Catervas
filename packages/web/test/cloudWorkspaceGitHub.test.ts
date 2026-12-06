import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CLOUD_GITHUB_WORDS, CloudWorkspaceGitHubPanel } from "../src/CloudWorkspaceGitHub";

// The owner looked for the GitHub button at the top of a workspace in the cloud on 6 December 2026, and it was not there.
const group = { id: "grp_1", name: "Acme" } as never;
const none = { signedIn: false, login: null, at: null, repositories: [] };
const signedIn = { signedIn: true, login: "ada-on-github", at: 1, repositories: ["acme/site"] };
const render = (owner: boolean, status: typeof none) => renderToStaticMarkup(createElement(CloudWorkspaceGitHubPanel, { group, owner, status, onStatus: () => undefined }));

describe("a workspace's GitHub panel in the cloud", () => {
  it("lets an Owner sign the workspace in with a code, and tells a Member that only an Owner can", () => {
    expect(render(true, none)).toContain("Sign in to GitHub");
    expect(render(true, none)).toContain("has no GitHub account yet");
    expect(render(false, none)).toContain(CLOUD_GITHUB_WORDS.ownerOnly);
    expect(render(false, none)).not.toContain("Sign in to GitHub");
  });

  it("names the account and the repositories the agents may work on, which only an Owner changes", () => {
    const owner = render(true, signedIn);
    expect(owner).toContain("ada-on-github");
    expect(owner).toContain(CLOUD_GITHUB_WORDS.someRepositories);
    expect(owner).toContain("acme/site");
    expect(owner).toContain("Limit to this repository");
    expect(render(false, signedIn)).not.toContain("Limit to this repository");
    expect(render(true, { ...signedIn, repositories: [] })).toContain(CLOUD_GITHUB_WORDS.allRepositories);
  });
});
