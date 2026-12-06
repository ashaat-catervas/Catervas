import { useEffect, useState } from "react";
import { Check, ExternalLink, Pencil, RotateCcw, Trash2, X } from "lucide-react";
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
  kind: "blog" | "change";
  state: "asked" | "draft" | "approved" | "rejected";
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
}

export interface DraftsView {
  limits: { perDay: number; waiting: number };
  blogToday: number;
  waitingNow: number;
  drafts: Draft[];
}

const STATE_LABEL: Record<Draft["state"], string> = { asked: "Asked the agent", draft: "Draft", approved: "Approved", rejected: "Rejected" };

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

function BlogDraft({ draft, base, groupId, onChange, onProblem }: { draft: Draft; base: string; groupId: string; onChange: (next: DraftsView) => void; onProblem: (words: string) => void }) {
  const [editing, setEditing] = useState(false);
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
            {draft.changedAt && draft.state !== "draft" ? ` · ${STATE_LABEL[draft.state]} by ${draft.changedBy ?? "someone"}, ${when(draft.changedAt)}` : ""}
          </p>
          {draft.pageGone && <p className="text-[12px] text-fail-ink">Someone deleted the page of this draft. Bring it back from Deleted pages, or reject the draft.</p>}
          {draft.checks && draft.state !== "rejected" && <DraftChecks checks={draft.checks} />}
        </>
      )}
      {editing ? (
        <DetailsForm draft={draft} base={base} onChange={onChange} onCancel={() => setEditing(false)} onProblem={onProblem} />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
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
  if (!view) return <p className="text-ink-3">Reading the drafts…</p>;
  const blog = view.drafts.filter((draft) => draft.kind === "blog");
  const open = blog.filter((draft) => draft.state !== "rejected");
  const rejected = blog.filter((draft) => draft.state === "rejected");
  return (
    <div className="space-y-3">
      <p className="text-ink-3">
        Press Draft a blog post on a fix, and the workspace's agent writes the post as a page. Read it, change it like any page, then reject it or keep it. The agent writes at most{" "}
        {view.limits.perDay} {view.limits.perDay === 1 ? "post" : "posts"} a day, and none while {view.limits.waiting} drafts wait for your choice.
      </p>
      {open.length === 0 ? (
        <p className="rounded-xl border border-line bg-panel p-4 text-ink-3">No blog drafts yet. Open the Fixes tab and press Draft a blog post on a search or a buyer question.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-panel">
          {open.map((draft) => (
            <BlogDraft key={draft.id} draft={draft} base={base} groupId={groupId} onChange={setView} onProblem={onProblem} />
          ))}
        </ul>
      )}
      {rejected.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium text-ink-2">Rejected ({rejected.length})</summary>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-panel">
            {rejected.map((draft) => (
              <BlogDraft key={draft.id} draft={draft} base={base} groupId={groupId} onChange={setView} onProblem={onProblem} />
            ))}
          </ul>
        </details>
      )}
    </div>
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
