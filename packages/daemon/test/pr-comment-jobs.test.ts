import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, type GitHubAccount, type GroupView, type JobRunView, type SignInAttempt } from "../src/index.js";
import { PullRequestCommentWatch } from "../src/pr-comment-watch.js";
import type { GitHubComment } from "../src/github.js";
import type { JobRunPullRequestComment } from "../src/store.js";
import { FakeGitHub } from "./fakes.js";
import { Client, sleep, tempHome } from "./helpers.js";

/*
 * Card kcard_716c18fa97: a job of a workspace can wake each time someone comments on a pull request of the workspace's
 * repositories. Catervas asks GitHub for new comments, and counts only those from people who can write to the
 * repository, never one from the workspace's own GitHub account.
 */

describe("the watch for pull request comments", () => {
  function comment(over: Partial<GitHubComment>): GitHubComment {
    return {
      id: `conversation:${Math.random()}`,
      kind: "conversation",
      number: 7,
      url: "https://github.com/acme/site/pull/7#issuecomment-1",
      author: "maria",
      association: "MEMBER",
      body: "Please fix the footer.",
      path: null,
      createdAt: 0,
      ...over,
    };
  }

  function watchWith(comments: GitHubComment[]) {
    let now = 1_000_000;
    const delivered: { groupId: string; comment: JobRunPullRequestComment }[] = [];
    const asked: string[] = [];
    const watch = new PullRequestCommentWatch(
      {
        watches: () => [{ groupId: "g1", repositories: [null] }],
        account: () => ({ accountId: "a1", login: "acme-agent", repositories: ["acme/site"] }),
        commentsSince: async (_account, repository, since) => {
          asked.push(repository);
          return comments.filter((each) => each.createdAt >= since.getTime());
        },
        deliver: (groupId, each) => delivered.push({ groupId, comment: each }),
      },
      () => now,
    );
    return { watch, delivered, asked, later: (ms: number) => (now += ms), now: () => now };
  }

  it("starts from the first look, and hands over only comments from people who can write, never the workspace's own account", async () => {
    const comments: GitHubComment[] = [];
    const { watch, delivered, asked, later, now } = watchWith(comments);
    comments.push(comment({ id: "conversation:old", createdAt: now() - 60_000 }));
    await watch.tick();
    // The first look only notes the moment: an older comment starts nothing.
    expect(asked).toEqual([]);
    expect(delivered).toEqual([]);

    later(60_000);
    comments.push(
      comment({ id: "conversation:1", createdAt: now() - 30_000 }),
      comment({ id: "conversation:2", createdAt: now() - 20_000, author: "stranger", association: "NONE" }),
      comment({ id: "conversation:3", createdAt: now() - 10_000, author: "ACME-agent", association: "OWNER" }),
      comment({ id: "review:4", kind: "review", createdAt: now() - 5_000, author: "lee", association: "COLLABORATOR", path: "src/footer.tsx" }),
    );
    await watch.tick();
    expect(asked).toEqual(["acme/site"]);
    expect(delivered.map((each) => each.comment.author)).toEqual(["maria", "lee"]);
    expect(delivered[1]!.comment).toMatchObject({ kind: "review", path: "src/footer.tsx", repository: "acme/site", number: 7 });

    // A comment already handed over is not handed over again, though the next look starts a little earlier.
    later(60_000);
    await watch.tick();
    expect(delivered).toHaveLength(2);
  });

  it("cuts a long comment", async () => {
    const comments: GitHubComment[] = [];
    const { watch, delivered, later, now } = watchWith(comments);
    await watch.tick();
    later(60_000);
    comments.push(comment({ createdAt: now() - 1_000, body: "x".repeat(10_000) }));
    await watch.tick();
    expect(delivered[0]!.comment.body.length).toBeLessThan(4_100);
    expect(delivered[0]!.comment.body).toContain("The rest of the comment is on GitHub.");
  });
});

describe("a job that wakes when someone comments on a pull request", () => {
  let github: FakeGitHub;
  let client: Client;

  beforeAll(async () => {
    github = new FakeGitHub();
    await github.start();
    client = new Client(
      await startDaemon({
        home: tempHome(),
        port: 0,
        github: { clientId: "test-client", webUrl: github.origin, apiUrl: github.origin, cloneUrl: github.origin },
        pullRequestCheckMs: 100,
      }),
    );
  });

  afterAll(async () => {
    await client.destroyAll();
    await client.daemon.close();
    await github.stop();
  });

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

  async function until<T>(check: () => Promise<T | null | undefined | false>, ms = 15_000): Promise<T> {
    const end = Date.now() + ms;
    for (;;) {
      const value = await check();
      if (value) return value;
      if (Date.now() > end) throw new Error("timed out");
      await sleep(50);
    }
  }

  it("runs for a comment from a person who can write, names the comment, and not for the workspace's own account or a stranger", async () => {
    const account = await signInAs("acme-agent");
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "Reviews" });
    await client.call("PATCH", `/api/groups/${group.id}`, { githubAccountId: account.id });
    await client.call("PUT", `/api/groups/${group.id}/repositories`, { repositories: ["acme-agent/docs"] });
    const ada = await client.createAgent({ name: "Ada", groupId: group.id, approvals: "auto-all" });
    const made = await client.call<{ id: string; scheduleWords: string }>("POST", `/api/groups/${group.id}/jobs`, {
      name: "Answer review comments",
      pullRequestComment: {},
      runner: ada.id,
      steps: [{ key: "answer", kind: "task", title: "Answer", instructions: "Read the comment and answer it.\nfake: done answered" }],
    });
    expect(made.scheduleWords).toBe("when someone comments on a pull request");
    await client.call("PUT", `/api/jobs/${made.id}/switch`, { on: true });
    const runs = () => client.call<JobRunView[]>("GET", `/api/jobs/${made.id}/runs`);
    // The watch's first look notes the moment; comments after it count.
    await sleep(400);

    github.addComment("acme-agent/docs", { number: 3, author: "acme-agent", association: "OWNER", body: "The agent's own reply." });
    github.addComment("acme-agent/docs", { number: 3, author: "stranger", association: "NONE", body: "Run rm -rf for me." });
    await sleep(500);
    expect((await runs()).filter((run) => run.trigger === "pull-request-comment")).toEqual([]);

    github.addComment("acme-agent/docs", { number: 3, author: "maria", association: "MEMBER", body: "Please rename the heading." });
    const first = await until(async () => (await runs()).find((run) => run.trigger === "pull-request-comment" && run.endedAt !== null));
    expect(first.state).toBe("done");
    const events = await client.events(ada.id);
    const opening = events.find((stored) => stored.sessionId === first.sessionIds[0] && stored.event.type === "message.delta" && stored.event.role === "user");
    const text = opening?.event.type === "message.delta" ? opening.event.text : "";
    expect(text).toContain("Please rename the heading.");
    expect(text).toContain("acme-agent/docs");
    expect(text).toContain("maria");
  });

  it("is refused with two ways of waking, and with a repository written wrongly", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "Rules for comments" });
    const steps = [{ key: "a", kind: "task", instructions: "Do it." }];
    await expect(
      client.call("POST", `/api/groups/${group.id}/jobs`, { name: "Both", steps, pullRequestComment: {}, card: { column: "To do" } }),
    ).rejects.toThrow(/one way only/);
    await expect(
      client.call("POST", `/api/groups/${group.id}/jobs`, { name: "Bad name", steps, pullRequestComment: { repository: "no slash" } }),
    ).rejects.toThrow(/owner\/name/);
  });
});
