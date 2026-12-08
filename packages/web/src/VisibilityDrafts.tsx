import { useEffect, useState } from "react";
import { Check, ExternalLink, GitPullRequest, Pencil, RotateCcw, Send, Trash2, X } from "lucide-react";
import { call, when } from "./visibilityApi";
import { store } from "./store";
import { Button, FIELD } from "./ui";

/*
 * Visibility's drafts (Phase 3, part 2): what the workspace's agent wrote for a fix, kept as a page of the workspace
 * (visibility-drafts.ts). Blog posts are on the Blog drafts tab; a drafted change shows under its fix on the Fixes tab.
 */

export interface Draft {
  id: string;
  fixId: string;
  kind: "blog" | "change" | "note";
  state: "asked" | "draft" | "approved" | "rejected" | "in-review" | "published";
  fix: { kind: string; subject: string; title: string; why: string };
  cardId: string | null;
  pageId: string | null;
  title: string;
  description: string;
  slug: string;
  askedBy: string | null;
  askedAt: number;
  writtenBy: string | null;
  writtenAt: number | null;
  changedBy: string | null;
  changedAt: number | null;
  checks: { problems: string[]; facts: string[]; words: number } | null;
  pageGone: boolean;
  /** For a note: its text, for the person's own mail program. */
  noteText?: string;
  prRepo?: string | null;
  prNumber?: number | null;
  prUrl?: string | null;
  liveUrl?: string | null;
  publishedBy?: string | null;
  publishedAt?: number | null;
  note?: string | null;
}

export interface Publishing {
  way: "github" | "wordpress" | null;
  repo: string | null;
  folder: string | null;
  base: string | null;
  postsUrl: string | null;
  githubConnected: boolean;
  wordpressSite: string | null;
}

export interface WordPressPerson {
  personId: string;
  name: string;
  userLogin: string;
  roles: string[];
  canPublish: boolean;
  connectedAt: number;
}

export interface WordPressView {
  siteUrl: string | null;
  people: WordPressPerson[];
  me: WordPressPerson | null;
  /** Whether Connect WordPress is offered; where it is not, as in Catervas Cloud, a person pastes an application password. */
  browserSignIn?: boolean;
}

/** The workspace's WordPress site and the accounts connected to it, read again whenever `stamp` changes. */
function useWordPress(base: string, on: boolean, stamp: unknown): [WordPressView | null, (next: WordPressView) => void, () => void] {
  const [view, setView] = useState<WordPressView | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!on) return setView(null);
    void call<WordPressView>("GET", `${base}/wordpress`).then(setView, () => setView(null));
  }, [base, on, stamp, again]);
  return [view, setView, () => setAgain((n) => n + 1)];
}

/** Open WordPress's page that approves Visibility in a new tab, and read the accounts again when the person comes back. */
async function connectWordPress(base: string, onProblem: (words: string) => void, onBack: () => void): Promise<void> {
  // The tab opens at once, while the press still counts as the person's.
  const tab = window.open("about:blank", "_blank");
  try {
    const { url } = await call<{ url: string }>("POST", `${base}/wordpress/connect`);
    if (tab) tab.location.href = url;
    else window.location.href = url;
    const back = () => {
      window.removeEventListener("focus", back);
      onBack();
    };
    window.addEventListener("focus", back);
  } catch (error) {
    tab?.close();
    onProblem((error as Error).message);
  }
}

export interface DraftsView {
  limits: { perDay: number; waiting: number };
  publishing: Publishing;
  /** Whether the agent may publish posts without a person's approval, and who switched it on. */
  autoPublish: { on: boolean; by: string | null; at: number | null };
  blogToday: number;
  waitingNow: number;
  drafts: Draft[];
}

const STATE_LABEL: Record<Draft["state"], string> = { asked: "Asked the agent", draft: "Draft", approved: "Approved", rejected: "Rejected", "in-review": "In review", published: "Published" };

/** Read the drafts, again whenever `stamp` changes. */
export function useDrafts(base: string, stamp: unknown, onProblem: (words: string) => void): [DraftsView | null, (next: DraftsView) => void] {
  const [view, setView] = useState<DraftsView | null>(null);
  useEffect(() => {
    void call<DraftsView>("GET", `${base}/drafts`).then(setView, (error: Error) => onProblem(error.message));
  }, [base, stamp, onProblem]);
  return [view, setView];
}

/** The buttons that change a draft's state, shared by the Blog drafts tab and a fix with a drafted change. */
export function DraftButtons({ draft, base, groupId, onChange, onProblem }: { draft: Draft; base: string; groupId: string; onChange: (next: DraftsView) => void; onProblem: (words: string) => void }) {
  const [busy, setBusy] = useState(false);
  const send = (method: string, route: string, body?: unknown) => {
    setBusy(true);
    void call<DraftsView>(method, route, body)
      .then(onChange, (error: Error) => onProblem(error.message))
      .finally(() => setBusy(false));
  };
  const choose = (state: "approved" | "rejected" | "draft") => send("PUT", `${base}/drafts/${draft.id}/state`, { state });
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {draft.pageId && !draft.pageGone && (
        <Button dense icon={<ExternalLink size={14} />} onClick={() => store.showItem(groupId, draft.pageId!)}>
          {draft.kind === "blog" ? "Read and edit the post" : "Read the draft"}
        </Button>
      )}
      {draft.state === "draft" && draft.kind === "change" && (
        <Button dense variant="primary" icon={<Check size={14} />} disabled={busy} onClick={() => choose("approved")}>
          Approve
        </Button>
      )}
      {(draft.state === "draft" || draft.state === "approved") && (
        <Button dense icon={<X size={14} />} disabled={busy} onClick={() => choose("rejected")}>
          Reject
        </Button>
      )}
      {draft.state === "asked" && (
        <Button dense icon={<X size={14} />} disabled={busy} onClick={() => choose("rejected")}>
          Cancel the request
        </Button>
      )}
      {draft.state === "rejected" && draft.pageId && (
        <Button dense icon={<RotateCcw size={14} />} disabled={busy} onClick={() => choose("draft")}>
          Open again
        </Button>
      )}
      {draft.state === "rejected" && (
        <Button dense icon={<Trash2 size={14} />} disabled={busy} onClick={() => send("DELETE", `${base}/drafts/${draft.id}`)}>
          Delete from the list
        </Button>
      )}
    </div>
  );
}

/** What a program found in a draft: the problems to fix, and the sentences for the person to check. */
function DraftChecks({ checks }: { checks: NonNullable<Draft["checks"]> }) {
  return (
    <div className="space-y-1.5">
      {checks.problems.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-[12px] text-fail-ink">
          {checks.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      {checks.facts.length > 0 && (
        <details className="text-[12px] text-ink-2">
          <summary className="cursor-pointer font-medium text-ink">
            Check {checks.facts.length} {checks.facts.length === 1 ? "sentence" : "sentences"} with a number, a quotation or a claim
          </summary>
          <p className="mt-1 text-ink-3">A program cannot tell a true fact from an invented one. Make sure that your site can prove each of these before you publish.</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {checks.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function DetailsForm({ draft, base, onChange, onCancel, onProblem }: { draft: Draft; base: string; onChange: (next: DraftsView) => void; onCancel: () => void; onProblem: (words: string) => void }) {
  const [title, setTitle] = useState(draft.title);
  const [description, setDescription] = useState(draft.description);
  const [slug, setSlug] = useState(draft.slug);
  const [busy, setBusy] = useState(false);
  const save = () => {
    setBusy(true);
    void call<DraftsView>("PUT", `${base}/drafts/${draft.id}`, { title, description, slug })
      .then((next) => {
        onChange(next);
        onCancel();
      }, (error: Error) => onProblem(error.message))
      .finally(() => setBusy(false));
  };
  return (
    <div className="space-y-2 rounded-lg border border-line p-3">
      <label className="block">
        <span className="text-[12px] text-ink-3">Title ({title.length} of about 60 characters)</span>
        <input className={`${FIELD} w-full`} value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="block">
        <span className="text-[12px] text-ink-3">Description for search results ({description.length} of 50 to 160 characters)</span>
        <textarea className={`${FIELD} h-auto min-h-16 w-full py-1.5`} value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      {draft.kind === "blog" && (
        <label className="block">
          <span className="text-[12px] text-ink-3">Address of the post</span>
          <input className={`${FIELD} w-full`} value={slug} onChange={(event) => setSlug(event.target.value)} />
        </label>
      )}
      <div className="flex gap-2">
        <Button dense variant="primary" disabled={busy} onClick={save}>
          Save
        </Button>
        <Button dense onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function BlogDraft({
  draft,
  base,
  groupId,
  publishing,
  wordpress,
  onWordPress,
  onChange,
  onProblem,
}: {
  draft: Draft;
  base: string;
  groupId: string;
  publishing: Publishing;
  wordpress: WordPressView | null;
  onWordPress: () => void;
  onChange: (next: DraftsView) => void;
  onProblem: (words: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [publishingNow, setPublishingNow] = useState(false);
  const publish = () => {
    setPublishingNow(true);
    void call<DraftsView>("POST", `${base}/drafts/${draft.id}/publish`)
      .then(onChange, (error: Error) => onProblem(error.message))
      .finally(() => setPublishingNow(false));
  };
  return (
    <li className="space-y-1.5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${draft.state === "draft" ? "bg-run-soft text-run-ink" : "bg-hover text-ink-2"}`}>{STATE_LABEL[draft.state]}</span>
        <span className="min-w-0 flex-1 font-medium break-words text-ink">{draft.title || draft.fix.title}</span>
      </div>
      <p className="text-ink-2">Answers: "{draft.fix.subject}"</p>
      {draft.state === "asked" ? (
        <p className="text-[12px] text-ink-3">
          {draft.askedBy ?? "Someone"} asked the agent, {when(draft.askedAt)}. The agent has a card on the board for it.
        </p>
      ) : (
        <>
          {draft.description && <p className="text-[12px] text-ink-3">{draft.description}</p>}
          <p className="text-[12px] text-ink-3">
            {draft.slug ? `Address: ${draft.slug} · ` : ""}
            {draft.checks ? `${draft.checks.words} words · ` : ""}
            Written by {draft.writtenBy ?? "the agent"}
            {draft.writtenAt ? `, ${when(draft.writtenAt)}` : ""}
            {draft.changedAt && (draft.state === "approved" || draft.state === "rejected") ? ` · ${STATE_LABEL[draft.state]} by ${draft.changedBy ?? "someone"}, ${when(draft.changedAt)}` : ""}
          </p>
          {draft.pageGone && <p className="text-[12px] text-fail-ink">Someone deleted the page of this draft. Bring it back from Deleted pages, or reject the draft.</p>}
          {draft.note && draft.state === "draft" && <p className="text-[12px] text-ink-2">{draft.note}</p>}
          {draft.state === "draft" && publishing.way === "wordpress" && wordpress?.me && !wordpress.me.canPublish && (
            <p className="text-[12px] text-fail-ink">Your WordPress account is a Contributor, so it can only send posts for review. Ask the site's administrator for the role Author, then connect WordPress again.</p>
          )}
          {(draft.state === "in-review" || draft.state === "published") && (
            <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-ink-2">
              {draft.prUrl ? <GitPullRequest size={13} /> : <Check size={13} />}
              {draft.state === "in-review"
                ? `${draft.publishedBy ?? "Someone"} pressed Publish${draft.publishedAt ? `, ${when(draft.publishedAt)}` : ""}. The post goes live when someone merges the pull request.`
                : `Published by ${draft.publishedBy ?? "someone"}${draft.publishedAt ? `, ${when(draft.publishedAt)}` : ""}.`}
              {draft.prUrl && (
                <a className="font-medium text-[var(--color-focus)] underline-offset-2 hover:underline" href={draft.prUrl} target="_blank" rel="noreferrer">
                  Pull request {draft.prNumber ? `#${draft.prNumber}` : ""}
                </a>
              )}
              {draft.liveUrl && (
                <a className="font-medium text-[var(--color-focus)] underline-offset-2 hover:underline" href={draft.liveUrl} target="_blank" rel="noreferrer">
                  Open the post
                </a>
              )}
            </p>
          )}
          {draft.checks && draft.state !== "rejected" && <DraftChecks checks={draft.checks} />}
        </>
      )}
      {editing ? (
        <DetailsForm draft={draft} base={base} onChange={onChange} onCancel={() => setEditing(false)} onProblem={onProblem} />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {draft.state === "draft" && (publishing.way === "github" || (publishing.way === "wordpress" && wordpress?.me?.canPublish)) && (
            <Button dense variant="primary" icon={<Send size={14} />} className="mt-1" disabled={publishingNow} onClick={publish}>
              {publishingNow ? (publishing.way === "github" ? "Opening the pull request…" : "Publishing…") : "Publish"}
            </Button>
          )}
          {draft.state === "draft" && publishing.way === "wordpress" && wordpress && !wordpress.me && wordpress.browserSignIn !== false && (
            <Button dense variant="primary" icon={<Send size={14} />} className="mt-1" onClick={() => void connectWordPress(base, onProblem, onWordPress)}>
              Connect WordPress
            </Button>
          )}
          {draft.state === "draft" && publishing.way === "wordpress" && wordpress && !wordpress.me && wordpress.browserSignIn === false && (
            <p className="mt-1 text-[12px] text-ink-3">To publish, connect your WordPress account under Settings, in Where posts go.</p>
          )}
          <DraftButtons draft={draft} base={base} groupId={groupId} onChange={onChange} onProblem={onProblem} />
          {draft.state === "draft" && (
            <Button dense icon={<Pencil size={14} />} className="mt-1" onClick={() => setEditing(true)}>
              Change the title and address
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function BlogDraftsTab({ base, groupId, stamp, onProblem }: { base: string; groupId: string; stamp: unknown; onProblem: (words: string) => void }) {
  const [view, setView] = useDrafts(base, stamp, onProblem);
  const [wordpress, , readWordPress] = useWordPress(base, view?.publishing.way === "wordpress", stamp);
  if (!view) return <p className="text-ink-3">Reading the drafts…</p>;
  const blog = view.drafts.filter((draft) => draft.kind === "blog");
  const open = blog.filter((draft) => draft.state !== "rejected");
  const rejected = blog.filter((draft) => draft.state === "rejected");
  return (
    <div className="space-y-3">
      <p className="text-ink-3">
        Press Draft a blog post on a fix, and the workspace's agent writes the post as a page. Read it, change it like any page, then publish or reject it. The agent writes at most{" "}
        {view.limits.perDay} {view.limits.perDay === 1 ? "post" : "posts"} a day, and none while {view.limits.waiting} drafts wait for your choice.
      </p>
      {view.publishing.way === null && <p className="rounded-lg bg-hover px-3 py-2 text-ink-2">To publish a post, choose where posts go under Settings, in Where posts go.</p>}
      {view.publishing.way === "github" && <p className="text-ink-3">Publish opens a pull request on {view.publishing.repo} with the post. You are named as its author. The post goes live when someone merges the pull request.</p>}
      {view.publishing.way === "wordpress" && (
        <p className="text-ink-3">
          Publish puts the post live on {view.publishing.wordpressSite}, under your own WordPress account
          {wordpress?.me ? ` (${wordpress.me.name})` : ""}. WordPress names you as the author.
        </p>
      )}
      {open.length === 0 ? (
        <p className="rounded-xl border border-line bg-panel p-4 text-ink-3">No blog drafts yet. Open the Fixes tab and press Draft a blog post on a search or a buyer question.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-panel">
          {open.map((draft) => (
            <BlogDraft key={draft.id} draft={draft} base={base} groupId={groupId} publishing={view.publishing} wordpress={wordpress} onWordPress={readWordPress} onChange={setView} onProblem={onProblem} />
          ))}
        </ul>
      )}
      {rejected.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium text-ink-2">Rejected ({rejected.length})</summary>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-panel">
            {rejected.map((draft) => (
              <BlogDraft key={draft.id} draft={draft} base={base} groupId={groupId} publishing={view.publishing} wordpress={wordpress} onWordPress={readWordPress} onChange={setView} onProblem={onProblem} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Where blog posts go, under Settings: by hand, or a GitHub pull request on one of the workspace's repositories. */
export function PublishSettings({ base, groupId, owner, onProblem }: { base: string; groupId: string; owner: boolean; onProblem: (words: string) => void }) {
  const [view, setView] = useDrafts(base, null, onProblem);
  const [repos, setRepos] = useState<string[] | null>(null);
  const [form, setForm] = useState<{ way: "github" | "wordpress" | null; repo: string; folder: string; base: string; postsUrl: string; siteUrl: string } | null>(null);
  const [wordpress, setWordPress, readWordPress] = useWordPress(base, view?.publishing.way === "wordpress", view?.publishing.wordpressSite);
  const [paste, setPaste] = useState({ user: "", password: "" });
  useEffect(() => {
    void call<{ account: { id: string } | null; chosen: boolean; repositories: { fullName: string; status: string }[] }>("GET", `/api/groups/${groupId}/repositories`).then(
      async (found) => {
        if (!found.account) return setRepos([]);
        if (found.chosen) return setRepos(found.repositories.filter((repo) => repo.status === "connected").map((repo) => repo.fullName));
        const all = await call<{ fullName: string }[]>("GET", `/api/github/accounts/${found.account.id}/repositories`).catch(() => []);
        setRepos(all.map((repo) => repo.fullName));
      },
      () => setRepos([]),
    );
  }, [groupId]);
  if (!view) return null;
  const now = form ?? { way: view.publishing.way, repo: view.publishing.repo ?? "", folder: view.publishing.folder ?? "", base: view.publishing.base ?? "", postsUrl: view.publishing.postsUrl ?? "", siteUrl: view.publishing.wordpressSite ?? "" };
  const set = (change: Partial<typeof now>) => setForm({ ...now, ...change });
  const save = () =>
    void call<DraftsView>("PUT", `${base}/publishing`, { ...now, repo: now.way === "github" ? now.repo : null }).then((next) => {
      setView(next);
      setForm(null);
    }, (error: Error) => onProblem(error.message));
  return (
    <>
      <p className="text-ink-2">Publish does the same thing for every post of this workspace. The person who presses Publish is the post's author.</p>
      <div className="space-y-1.5">
        {(
          [
            [null, "By hand", "Publish is not shown. Copy a post from its page to your site yourself."],
            ["wordpress", "WordPress", "Publish puts the post live on your WordPress site, under the WordPress account of the person who pressed it."],
            ["github", "A GitHub pull request", "Publish adds the post to your site's repository in a pull request. It goes live when someone merges it."],
          ] as const
        ).map(([way, label, words]) => (
          <label key={label} className="flex items-start gap-2">
            <input type="radio" className="mt-1" disabled={!owner} checked={now.way === way} onChange={() => set({ way })} />
            <span>
              <span className="font-medium text-ink">{label}</span>
              <span className="block text-[12px] text-ink-3">{words}</span>
            </span>
          </label>
        ))}
      </div>
      {now.way === "wordpress" && (
        <label className="block">
          <span className="text-[12px] text-ink-3">Address of your WordPress site, such as https://example.com</span>
          <input className={`${FIELD} block w-full`} disabled={!owner} value={now.siteUrl} onChange={(event) => set({ siteUrl: event.target.value })} />
        </label>
      )}
      {now.way === "github" &&
        (!view.publishing.githubConnected ? (
          <p className="rounded-lg bg-hover px-3 py-2 text-ink-2">Connect GitHub to this workspace first, with the GitHub button at the top of the workspace.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="text-[12px] text-ink-3">Repository of your site</span>
              <select className={`${FIELD} block w-full`} disabled={!owner} value={now.repo} onChange={(event) => set({ repo: event.target.value })}>
                <option value="">Choose…</option>
                {(repos ?? []).map((repo) => (
                  <option key={repo} value={repo}>
                    {repo}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] text-ink-3">Folder of the posts, such as content/blog</span>
              <input className={`${FIELD} block w-full`} disabled={!owner} value={now.folder} onChange={(event) => set({ folder: event.target.value })} />
            </label>
            <label className="block">
              <span className="text-[12px] text-ink-3">Branch that takes the pull request (empty: the main branch)</span>
              <input className={`${FIELD} block w-full`} disabled={!owner} value={now.base} onChange={(event) => set({ base: event.target.value })} />
            </label>
            <label className="block">
              <span className="text-[12px] text-ink-3">Address of your posts, such as https://example.com/blog/</span>
              <input className={`${FIELD} block w-full`} disabled={!owner} value={now.postsUrl} onChange={(event) => set({ postsUrl: event.target.value })} />
            </label>
          </div>
        ))}
      {owner && (
        <Button variant="plain" disabled={form === null} onClick={save}>
          Save where posts go
        </Button>
      )}
      {view.publishing.way !== null && form === null && (
        <label className="flex items-start gap-2 border-t border-line pt-3">
          <input
            type="checkbox"
            className="mt-1"
            disabled={!owner}
            checked={view.autoPublish.on}
            onChange={(event) =>
              void call<DraftsView>("PUT", `${base}/publishing/auto`, { on: event.target.checked }).then(setView, (error: Error) => onProblem(error.message))
            }
          />
          <span>
            <span className="font-medium text-ink">Let the agent publish posts without approval</span>
            <span className="block text-[12px] text-ink-3">
              {view.autoPublish.on
                ? `On since ${view.autoPublish.by ?? "a person"} switched it on. The agent publishes each post it writes in ${view.autoPublish.by ?? "that person"}'s name, as if they pressed Publish.`
                : "Off: a person presses Publish on each post. When on, the agent publishes the posts it writes, in your name."}
            </span>
          </span>
        </label>
      )}
      {view.publishing.way === "wordpress" && wordpress && form === null && (
        <div className="space-y-2 border-t border-line pt-3">
          <p className="font-medium text-ink">People who can publish</p>
          <p className="text-ink-3">Each person connects their own WordPress account, because WordPress names the person who publishes as the author.</p>
          {wordpress.people.length === 0 ? (
            <p className="text-ink-3">Nobody has connected a WordPress account yet.</p>
          ) : (
            <ul className="space-y-1">
              {wordpress.people.map((person) => (
                <li key={person.personId} className="text-ink-2">
                  {person.name} ({person.userLogin}){person.canPublish ? "" : ", a Contributor, who can only send posts for review"}
                </li>
              ))}
            </ul>
          )}
          {wordpress.me ? (
            <Button dense icon={<X size={14} />} onClick={() => void call<WordPressView>("DELETE", `${base}/wordpress/account`).then(setWordPress, (error: Error) => onProblem(error.message))}>
              Disconnect my WordPress account
            </Button>
          ) : (
            <>
              {wordpress.browserSignIn !== false && (
                <Button dense variant="primary" onClick={() => void connectWordPress(base, onProblem, readWordPress)}>
                  Connect WordPress
                </Button>
              )}
              <details className="text-[12px] text-ink-2" open={wordpress.browserSignIn === false}>
                <summary className="cursor-pointer">{wordpress.browserSignIn === false ? "Connect with an application password" : "Paste an application password instead"}</summary>
                <p className="mt-1 text-ink-3">In WordPress, open your profile, make an application password named Catervas Visibility, and paste it here.</p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <input className={`${FIELD} w-40`} placeholder="WordPress user name" aria-label="WordPress user name" value={paste.user} onChange={(event) => setPaste({ ...paste, user: event.target.value })} />
                  <input className={`${FIELD} w-64`} type="password" placeholder="Application password" aria-label="Application password" value={paste.password} onChange={(event) => setPaste({ ...paste, password: event.target.value })} />
                  <Button
                    dense
                    disabled={paste.user === "" || paste.password.length < 16}
                    onClick={() =>
                      void call<WordPressView>("PUT", `${base}/wordpress/account`, paste).then((next) => {
                        setWordPress(next);
                        setPaste({ user: "", password: "" });
                      }, (error: Error) => onProblem(error.message))
                    }
                  >
                    Save
                  </Button>
                </div>
              </details>
            </>
          )}
        </div>
      )}
    </>
  );
}

/** The limits of drafts, under Settings. */
export function DraftLimits({ base, owner, onProblem }: { base: string; owner: boolean; onProblem: (words: string) => void }) {
  const [view, setView] = useDrafts(base, null, onProblem);
  const [perDay, setPerDay] = useState<number | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  if (!view) return null;
  const day = perDay ?? view.limits.perDay;
  const wait = waiting ?? view.limits.waiting;
  const save = () =>
    void call<DraftsView>("PUT", `${base}/drafts/limits`, { perDay: day, waiting: wait }).then((next) => {
      setView(next);
      setPerDay(null);
      setWaiting(null);
    }, (error: Error) => onProblem(error.message));
  return (
    <>
      <p className="text-ink-2">The workspace's agent writes drafts only when someone asks on a fix. These numbers keep the drafts few enough to read with care.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="text-[12px] text-ink-3">Blog drafts a day</span>
          <input type="number" min={0} max={10} disabled={!owner} className={`${FIELD} block w-28`} value={day} onChange={(event) => setPerDay(Number(event.target.value))} />
        </label>
        <label className="block">
          <span className="text-[12px] text-ink-3">Drafts that can wait for a choice</span>
          <input type="number" min={1} max={20} disabled={!owner} className={`${FIELD} block w-28`} value={wait} onChange={(event) => setWaiting(Number(event.target.value))} />
        </label>
        {owner && (
          <Button variant="plain" disabled={day === view.limits.perDay && wait === view.limits.waiting} onClick={save}>
            Save the numbers
          </Button>
        )}
      </div>
    </>
  );
}
