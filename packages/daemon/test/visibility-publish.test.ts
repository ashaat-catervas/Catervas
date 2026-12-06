import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, type GitHubAccount, type GroupView, type SignInAttempt } from "../src/index.js";
import type { Store } from "../src/store.js";
import type { DraftsView, VisibilityDraftRecord } from "../src/visibility-drafts.js";
import { FakeGitHub } from "./fakes.js";
import { Client, sleep, tempHome } from "./helpers.js";

/*
 * Visibility's Publish as a GitHub pull request (Phase 3, part 3). A stand-in GitHub takes the new branch, the one file
 * and the pull request, so that the tests read what Visibility sent, and says when a pull request is merged or closed.
 */

let home: string;
let client: Client;
let github: FakeGitHub;
let group: GroupView;

const base = () => `/api/groups/${group.id}/visibility`;
const store = () => (client.daemon.manager as unknown as { store: Store }).store;

async function signInAs(login: string): Promise<GitHubAccount> {
  const attempt = await client.call<SignInAttempt>("POST", "/api/github/sign-in");
  github.confirm(attempt.userCode, login);
  for (let tries = 0; tries < 100; tries++) {
    const now = await client.call<SignInAttempt>("GET", `/api/github/sign-in/${attempt.id}`);
    if (now.status === "done") return now.account!;
    if (now.status === "failed") throw new Error(now.error);
    await sleep(20);
  }
  throw new Error("The sign-in never finished.");
}

/** A blog draft the agent wrote, as save_visibility_draft leaves it. */
function draft(id: string, slug: string): VisibilityDraftRecord {
  const page = client.daemon.manager.items.createPage(group.id, `Post ${slug}`, "Baker", "Harbour Bakery bakes sourdough every morning on Front Street.\n\n## When to come\n\nCome before nine for the warmest loaves.");
  const record: VisibilityDraftRecord = {
    id,
    groupId: group.id,
    fixId: `fix_${slug}`,
    kind: "blog",
    state: "draft",
    fix: { kind: "near-first-page", siteUrl: "sc-domain:harbourbakery.com", subject: "sourdough near me", title: 'Bring "sourdough near me" to Google\'s first page', why: "Position 9.", evidence: {} },
    cardId: null,
    pageId: page.id,
    title: 'Fresh "sourdough" in Portland',
    description: "Where to buy sourdough baked the same morning in Portland, and when to come for the warmest loaves.",
    slug,
    askedBy: "Owner",
    askedAt: Date.now(),
    writtenBy: "Baker",
    writtenAt: Date.now(),
    changedBy: null,
    changedAt: null,
  };
  store().putVisibilityDraft(record);
  return record;
}

beforeAll(async () => {
  github = new FakeGitHub();
  await github.start();
  github.setRepositories("ana", [
    { fullName: "ana/site", private: false },
    { fullName: "ana/other", private: true },
  ]);
  home = tempHome();
  client = new Client(await startDaemon({ home, port: 0, github: { clientId: "test-client", webUrl: github.origin, apiUrl: github.origin, cloneUrl: github.origin } }));
  const account = await signInAs("ana");
  group = await client.call<GroupView>("POST", "/api/groups", { name: "Harbour" });
  await client.call("PATCH", `/api/groups/${group.id}`, { githubAccountId: account.id });
  await client.call("PUT", `/api/groups/${group.id}/repositories`, { repositories: ["ana/site"] });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  await github.stop();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("publishing a blog post as a GitHub pull request", () => {
  it("needs a place for posts first, among the workspace's own repositories, with a safe folder", async () => {
    const first = draft("vdraft_first00001", "fresh-sourdough");
    await expect(client.call("POST", `${base()}/drafts/${first.id}/publish`)).rejects.toMatchObject({ status: 400, message: expect.stringContaining("Choose where posts go") });
    // A repository the account reaches but the workspace did not connect is refused, as is a folder that climbs out.
    await expect(client.call("PUT", `${base()}/publishing`, { way: "github", repo: "ana/other", folder: "content/blog" })).rejects.toMatchObject({ status: 400 });
    await expect(client.call("PUT", `${base()}/publishing`, { way: "github", repo: "ana/site", folder: "../etc" })).rejects.toMatchObject({ status: 400 });
    const saved = await client.call<DraftsView>("PUT", `${base()}/publishing`, { way: "github", repo: "ana/site", folder: "/content/blog/", postsUrl: "https://harbourbakery.com/blog/" });
    expect(saved.publishing).toEqual({ way: "github", repo: "ana/site", folder: "content/blog", base: null, postsUrl: "https://harbourbakery.com/blog/", githubConnected: true });
  });

  it("opens one pull request with the post as a Markdown file, naming the person who pressed Publish, and never merges", async () => {
    const view = await client.call<DraftsView>("POST", `${base()}/drafts/vdraft_first00001/publish`);
    const published = view.drafts.find((each) => each.id === "vdraft_first00001")!;
    expect(published).toMatchObject({ state: "in-review", prRepo: "ana/site", prNumber: 100, publishedBy: "Owner" });
    expect(published.prUrl).toBe(`${github.origin}/ana/site/pull/100`);
    const [file] = github.files;
    expect(file).toMatchObject({ repo: "ana/site", path: "content/blog/fresh-sourdough.md", message: 'Add the blog post "Fresh \\"sourdough\\" in Portland"'.replace(/\\"/g, '"') });
    expect(file!.branch).toMatch(/^visibility\/fresh-sourdough-\d+$/);
    expect(file!.content).toMatch(/^---\ntitle: "Fresh \\"sourdough\\" in Portland"\ndescription: "Where to buy/);
    expect(file!.content).toContain('\nauthor: "Owner"\nslug: fresh-sourdough\n---\n\nHarbour Bakery bakes sourdough');
    const [pull] = github.opened;
    expect(pull).toMatchObject({ repo: "ana/site", base: "main", head: file!.branch, title: 'Blog post: Fresh "sourdough" in Portland' });
    expect(pull!.body).toContain("Owner pressed Publish");
    expect(pull!.body).toContain("Catervas never merges it.");
    // Publishing twice, or rejecting a post in review, is refused.
    await expect(client.call("POST", `${base()}/drafts/vdraft_first00001/publish`)).rejects.toMatchObject({ status: 400 });
    await expect(client.call("PUT", `${base()}/drafts/vdraft_first00001/state`, { state: "rejected" })).rejects.toMatchObject({ status: 400 });
  });

  it("refuses an agent's own secret: only a person presses Publish", async () => {
    const agent = await client.createAgent({ start: true, groupId: group.id });
    const secret = await client.secretOf(agent.id);
    const second = draft("vdraft_agent0001", "agent-try");
    const answer = await fetch(`${client.daemon.url}${base()}/drafts/${second.id}/publish`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
    expect(answer.status).toBe(401);
    expect(store().visibilityDraft(group.id, second.id)!.state).toBe("draft");
  });

  it("marks the post published when the pull request is merged, and a draft again when it is closed", async () => {
    const drafts = client.daemon.manager.visibility.drafts!;
    // Asked at most every ten minutes, so a check made just now waits.
    github.setPull("ana/site", 100, "merged");
    await drafts.tick();
    expect(store().visibilityDraft(group.id, "vdraft_first00001")!.state).toBe("in-review");
    store().putVisibilityDraft({ ...store().visibilityDraft(group.id, "vdraft_first00001")!, checkedAt: 0 });
    await drafts.tick();
    expect(store().visibilityDraft(group.id, "vdraft_first00001")).toMatchObject({ state: "published", liveUrl: "https://harbourbakery.com/blog/fresh-sourdough" });
    expect(store().visibilityFixes(group.id).find((fix) => fix.id === "fix_fresh-sourdough")).toMatchObject({ state: "shipped", changedBy: "Owner" });

    const closing = draft("vdraft_closed001", "closed-post");
    await client.call("POST", `${base()}/drafts/${closing.id}/publish`);
    const number = store().visibilityDraft(group.id, closing.id)!.prNumber!;
    github.setPull("ana/site", number, "closed");
    store().putVisibilityDraft({ ...store().visibilityDraft(group.id, closing.id)!, checkedAt: 0 });
    await drafts.tick();
    const back = store().visibilityDraft(group.id, closing.id)!;
    expect(back.state).toBe("draft");
    expect(back.note).toMatch(/^The pull request was closed without a merge/);
  });

  it("keeps the draft and says GitHub's reason when GitHub refuses", async () => {
    const refused = draft("vdraft_refused01", "refused-post");
    github.publishRefusal = "Resource not accessible by integration";
    await expect(client.call("POST", `${base()}/drafts/${refused.id}/publish`)).rejects.toMatchObject({ message: expect.stringContaining("GitHub said: Resource not accessible by integration") });
    github.publishRefusal = null;
    expect(store().visibilityDraft(group.id, refused.id)!.state).toBe("draft");
  });
});
