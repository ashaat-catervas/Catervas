import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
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
    expect(saved.publishing).toEqual({ way: "github", repo: "ana/site", folder: "content/blog", base: null, postsUrl: "https://harbourbakery.com/blog/", githubConnected: true, wordpressSite: null });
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

  it("lets the agent publish only after a person switches on publishing without approval, in that person's name", async () => {
    const visibility = client.daemon.manager.visibility;
    const caller = { groupId: group.id, agentName: "Baker" };
    const post = draft("vdraft_auto00001", "auto-post");
    await expect(visibility.agentTool(caller, "publish_visibility_draft", { draft: post.id })).rejects.toMatchObject({ status: 403 });
    expect(store().visibilityDraft(group.id, post.id)!.state).toBe("draft");
    await client.call("PUT", `${base()}/publishing/auto`, { on: true });
    const opened = github.opened.length;
    const answer = (await visibility.agentTool(caller, "publish_visibility_draft", { draft: post.id })) as { state: string; pullRequest: string };
    expect(answer.state).toBe("in-review");
    expect(github.opened).toHaveLength(opened + 1);
    expect(github.opened.at(-1)!.body).toContain("The workspace's agent Baker wrote this post and published it from Visibility");
    expect(github.opened.at(-1)!.body).toContain("Owner switched on publishing without approval");
    expect(github.files.at(-1)!.content).toContain('author: "Owner"');
    expect(store().visibilityDraft(group.id, post.id)).toMatchObject({ state: "in-review", publishedBy: "Baker" });
    await client.call("PUT", `${base()}/publishing/auto`, { on: false });
  });
});

/*
 * A stand-in WordPress, as its REST reference describes it: the index that names the page approving applications, the
 * signed-in user with Basic authentication by application password, and new posts. "ana" may publish; "carl" is a
 * Contributor, whom WordPress refuses with rest_cannot_publish.
 */
class FakeWordPress {
  private server = http.createServer((request, response) => void this.handle(request, response));
  origin = "";
  posts: { author: string; title: string; content: string; excerpt: string; slug: string; status: string }[] = [];
  private readonly passwords = new Map([["ana", "abcd efgh ijkl mnop qrst uvwx"], ["carl", "zzzz yyyy xxxx wwww vvvv uuuu"]]);

  async start() {
    await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  stop() {
    return new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private async handle(request: http.IncomingMessage, response: http.ServerResponse) {
    let text = "";
    for await (const chunk of request) text += chunk;
    const json = (status: number, data: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(data));
    };
    const url = new URL(request.url ?? "/", this.origin);
    if (url.pathname === "/bad/wp-json/") return json(200, { name: "Bad", authentication: { "application-passwords": { endpoints: { authorization: "javascript:alert(document.cookie)" } } } });
    if (url.pathname === "/wp-json/") return json(200, { name: "Harbour", authentication: { "application-passwords": { endpoints: { authorization: `${this.origin}/wp-admin/authorize-application.php` } } } });
    const [user, password] = Buffer.from((request.headers.authorization ?? "").replace(/^Basic /, ""), "base64").toString().split(":");
    const known = user !== undefined && this.passwords.get(user)?.replace(/ /g, "") === password;
    if (!known) return json(401, { code: "incorrect_password", message: "The provided password is an invalid application password." });
    if (url.pathname === "/wp-json/wp/v2/users/me") {
      return json(200, user === "ana" ? { id: 1, name: "Ana Baker", roles: ["administrator"], capabilities: { publish_posts: true } } : { id: 2, name: "Carl", roles: ["contributor"], capabilities: { publish_posts: false } });
    }
    if (url.pathname === "/wp-json/wp/v2/posts" && request.method === "POST") {
      if (user !== "ana") return json(403, { code: "rest_cannot_publish", message: "Sorry, you are not allowed to publish posts in this post type." });
      const post = JSON.parse(text);
      this.posts.push({ author: user!, ...post });
      return json(201, { id: 10 + this.posts.length, link: `${this.origin}/${post.slug}/` });
    }
    json(404, { code: "rest_no_route", message: "No route was found matching the URL and request method." });
  }
}

describe("publishing a blog post to WordPress, with each person's own account", () => {
  let wordpress: FakeWordPress;
  beforeAll(async () => {
    wordpress = new FakeWordPress();
    await wordpress.start();
  });
  afterAll(() => wordpress.stop());

  it("refuses an address of a private network, and a site without application passwords", async () => {
    await expect(client.call("PUT", `${base()}/publishing`, { way: "wordpress", siteUrl: "http://10.0.0.5" })).rejects.toMatchObject({ status: 400 });
    await expect(client.call("PUT", `${base()}/publishing`, { way: "wordpress", siteUrl: "http://example.com" })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("https://") });
    await expect(client.call("PUT", `${base()}/publishing`, { way: "wordpress", siteUrl: `${wordpress.origin}/nothing-here` })).rejects.toMatchObject({ status: 400 });
    // A site that names a script, not a web address, as its page for approving applications is refused.
    await expect(client.call("PUT", `${base()}/publishing`, { way: "wordpress", siteUrl: `${wordpress.origin}/bad` })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("cannot open") });
  });

  it("connects a person through WordPress's page that approves applications, and never shows the password", async () => {
    const saved = await client.call<DraftsView>("PUT", `${base()}/publishing`, { way: "wordpress", siteUrl: `${wordpress.origin}/` });
    expect(saved.publishing).toMatchObject({ way: "wordpress", repo: null, wordpressSite: wordpress.origin });
    const { url } = await client.call<{ url: string }>("POST", `${base()}/wordpress/connect`);
    const page = new URL(url);
    expect(page.origin + page.pathname).toBe(`${wordpress.origin}/wp-admin/authorize-application.php`);
    expect(page.searchParams.get("app_name")).toBe("Catervas Visibility");
    const back = page.searchParams.get("success_url")!;
    expect(back).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/api\/visibility\/wordpress\/back\/[\w-]{20,}$/);
    expect(page.searchParams.get("reject_url")).toBe(`${back}?rejected=1`);
    // WordPress sends the browser back, without Catervas's sign-in, with the password in the address. Catervas sends it
    // on at once to the same address without the password.
    const first = await fetch(`${back}?site_url=${encodeURIComponent(wordpress.origin)}&user_login=ana&password=${encodeURIComponent("abcd efgh ijkl mnop qrst uvwx")}`, { redirect: "manual" });
    expect(first.status).toBe(303);
    expect(first.headers.get("location")).toBe(new URL(back).pathname);
    const shown = await fetch(new URL(first.headers.get("location")!, back));
    expect(await shown.text()).toContain("WordPress is connected as Ana Baker");
    // The state is good once.
    expect(await (await fetch(`${back}?user_login=ana&password=x`)).text()).toContain("too old or was used already");
    const view = await client.call<{ me: { name: string; canPublish: boolean } | null }>("GET", `${base()}/wordpress`);
    expect(view.me).toMatchObject({ name: "Ana Baker", canPublish: true });
    expect(JSON.stringify(view)).not.toContain("abcd");
  });

  it("publishes as the person who pressed Publish, as HTML with every text escaped, and the post is live at once", async () => {
    const post = draft("vdraft_wordpress1", "wordpress-post");
    const page = client.daemon.manager.items.readPage(group.id, post.pageId!);
    client.daemon.manager.items.writePage(group.id, page.item.id, "Fresh bread <script>alert(1)</script> daily.\n\n## Hours\n\n- Open at **7**\n- [Map](javascript:alert(1)) and [site](https://harbourbakery.com)", "Baker");
    const view = await client.call<DraftsView>("POST", `${base()}/drafts/${post.id}/publish`);
    expect(view.drafts.find((each) => each.id === post.id)).toMatchObject({ state: "published", publishedBy: "Owner", liveUrl: `${wordpress.origin}/wordpress-post/` });
    const [sent] = wordpress.posts;
    expect(sent).toMatchObject({ author: "ana", status: "publish", slug: "wordpress-post", excerpt: post.description });
    expect(sent!.content).toBe(
      '<p>Fresh bread &lt;script&gt;alert(1)&lt;/script&gt; daily.</p>\n<h2>Hours</h2>\n<ul><li>Open at <strong>7</strong></li><li><a href="#">Map</a> and <a href="https://harbourbakery.com">site</a></li></ul>',
    );
  });

  it("says plainly that a Contributor can only send posts for review, and keeps the draft", async () => {
    await client.call("PUT", `${base()}/wordpress/account`, { user: "carl", password: "zzzz yyyy xxxx wwww vvvv uuuu" });
    const post = draft("vdraft_wordpress2", "contributor-post");
    await expect(client.call("POST", `${base()}/drafts/${post.id}/publish`)).rejects.toMatchObject({ status: 400, message: expect.stringContaining("Your account is a Contributor") });
    expect(store().visibilityDraft(group.id, post.id)!.state).toBe("draft");
    // A wrong pasted password is refused before it is kept; Disconnect forgets the account.
    await expect(client.call("PUT", `${base()}/wordpress/account`, { user: "ana", password: "wrong wrong wrong wrong" })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("no longer accepts") });
    const after = await client.call<{ me: unknown }>("DELETE", `${base()}/wordpress/account`);
    expect(after.me).toBeNull();
    await expect(client.call("POST", `${base()}/drafts/${post.id}/publish`)).rejects.toMatchObject({ message: expect.stringContaining("Connect your own WordPress account first") });
  });
});
