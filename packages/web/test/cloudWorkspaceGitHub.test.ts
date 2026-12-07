import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CLOUD_GITHUB_WORDS, CloudWorkspaceGitHubPanel, RepositoryPicker } from "../src/CloudWorkspaceGitHub";

// The owner looked for the GitHub button at the top of a workspace in the cloud on 6 December 2026, and it was not there.
const group = { id: "grp_1", name: "Acme" } as never;
const none = { signedIn: false, login: null, at: null, repositories: [] };
const signedIn = { signedIn: true, login: "ada-on-github", at: 1, repositories: ["acme/site"] };
const plain = (html: string) => html.replaceAll("&#x27;", "'");
// The words a person reads: GitHub's mark stands for the word "GitHub" and keeps it as its title, so the text reads whole.
const words = (html: string) => html.replace(/<[^>]+>/g, "");
const render = (owner: boolean, status: typeof none) => plain(renderToStaticMarkup(createElement(CloudWorkspaceGitHubPanel, { group, owner, status, onStatus: () => undefined })));

describe("a workspace's GitHub panel in the cloud", () => {
  it("lets an Owner sign the workspace in with a code, and tells a Member that only an Owner can", () => {
    expect(render(true, none)).toContain("Sign in to GitHub");
    expect(render(true, none)).toContain("Not signed in");
    expect(words(render(false, none))).toContain(CLOUD_GITHUB_WORDS.ownerOnly);
    expect(render(false, none)).not.toContain("Sign in to GitHub");
  });

  it("shows GitHub's mark in place of the word, and keeps the word for screen readers and as a tooltip", () => {
    const page = render(true, none);
    expect(page).toContain('aria-label="Sign in to GitHub" title="Sign in to GitHub"');
    expect(page).toContain('<span class="sr-only">GitHub: </span>');
    expect(page).not.toMatch(/<h2[^>]*>GitHub<\/h2>/);
  });

  it("names the account and the repositories the agents may work on, which only an Owner changes", () => {
    const owner = render(true, signedIn);
    expect(owner).toContain("ada-on-github");
    expect(owner).toContain(CLOUD_GITHUB_WORDS.someRepositories);
    expect(owner).toContain("acme/site");
    expect(words(owner)).toContain(CLOUD_GITHUB_WORDS.reading);
    expect(words(render(false, signedIn))).not.toContain(CLOUD_GITHUB_WORDS.reading);
    expect(render(true, { ...signedIn, repositories: [] })).toContain(CLOUD_GITHUB_WORDS.allRepositories);
  });
});

// The owner asked on 6 December 2026 for a dropdown of the account's repositories instead of typing them.
describe("the dropdown of the account's repositories", () => {
  const choices = { repositories: [{ fullName: "ada/site", private: false }, { fullName: "ada/api", private: true }], moreOnGitHub: "https://github.com/apps/catervas/installations/new" };
  const picker = (offered: typeof choices.repositories, chosen = "") =>
    plain(renderToStaticMarkup(createElement(RepositoryPicker, { choices, offered, chosen, onChoose: () => undefined, onAdd: () => undefined })));

  it("offers each repository the workspace does not have yet, marks the private ones, and links to more on GitHub", () => {
    const page = picker(choices.repositories);
    expect(page).toContain("<select");
    expect(page).toContain(CLOUD_GITHUB_WORDS.choose(2));
    expect(page).toContain(">ada/site</option>");
    expect(page).toContain("ada/api (private)");
    expect(page).toContain('href="https://github.com/apps/catervas/installations/new"');
  });

  it("says so when every repository is chosen, or GitHub lists none", () => {
    expect(picker([])).toContain(CLOUD_GITHUB_WORDS.allChosen);
    const none = plain(renderToStaticMarkup(createElement(RepositoryPicker, { choices: { repositories: [], moreOnGitHub: null }, offered: [], chosen: "", onChoose: () => undefined, onAdd: () => undefined })));
    expect(words(none)).toContain(CLOUD_GITHUB_WORDS.noneListed);
    expect(none).toContain('aria-label="GitHub"');
  });
});
