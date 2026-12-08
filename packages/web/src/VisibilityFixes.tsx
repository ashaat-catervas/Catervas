import { useEffect, useState } from "react";
import { Check, FileText, RotateCcw, Sparkles, X } from "lucide-react";
import { call, CLAUDE_AGENT, MAKERS, when } from "./visibilityApi";
import { Button } from "./ui";
import { DraftButtons, useDrafts, type Draft, type DraftsView } from "./VisibilityDrafts";

/*
 * Visibility's Fixes tab (Phase 3, part 1): what to change first, which the daemon works out from Google's numbers
 * and the newest AI answers (visibility-fixes.ts). A person marks a fix done or rejected, or opens it again.
 */

export interface Fix {
  id: string;
  kind: "near-first-page" | "not-named" | "cited-unnamed" | "indexing" | "link-chance" | "agent-change";
  siteUrl: string | null;
  subject: string;
  title: string;
  why: string;
  evidence: { competitors?: string[]; models?: string[]; questions?: string[]; page?: string; link?: string | null; addedBy?: string };
  score: number;
  state: "new" | "drafted" | "approved" | "rejected" | "shipped";
  changedAt: number | null;
  changedBy: string | null;
  old: boolean;
}

const KIND_LABEL: Record<Fix["kind"], string> = {
  "near-first-page": "Google search",
  indexing: "Google indexing",
  "not-named": "AI answers",
  "cited-unnamed": "AI answers",
  "link-chance": "Link chance",
  "agent-change": "Found by the agent",
};

const STATE_LABEL: Record<Fix["state"], string> = { new: "New", drafted: "Drafted", approved: "Approved", rejected: "Rejected", shipped: "Done" };

type Shown = "open" | "shipped" | "rejected";
const isOpen = (fix: Fix) => fix.state === "new" || fix.state === "drafted" || fix.state === "approved";

/** The makers of the models asked, once each, such as "OpenAI, Google and Perplexity". */
function makersWords(models: string[]): string {
  const names = [
    ...new Set(
      models.map((model) => (model.startsWith(CLAUDE_AGENT) ? "Claude through your agent" : (MAKERS.find((each) => each.id === model.split("/")[0])?.name ?? model.split("/")[0]!))),
    ),
  ];
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function siteWords(siteUrl: string): string {
  return siteUrl.startsWith("sc-domain:") ? siteUrl.slice("sc-domain:".length) : siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** Read the fixes, again whenever `stamp` changes, such as after a new reading from Google. */
export function useFixes(base: string, stamp: unknown, onProblem: (words: string) => void): [Fix[] | null, (next: Fix[]) => void] {
  const [fixes, setFixes] = useState<Fix[] | null>(null);
  useEffect(() => {
    void call<Fix[]>("GET", `${base}/fixes`).then(setFixes, (error: Error) => onProblem(error.message));
  }, [base, stamp, onProblem]);
  return [fixes, setFixes];
}

/** The kinds of fix a blog post can answer, as the daemon's BLOG_FIX_KINDS. */
const BLOG_KINDS: Fix["kind"][] = ["near-first-page", "not-named"];

interface DraftHooks {
  groupId: string;
  /** The fix's newest draft that is not rejected, if any. */
  draft: Draft | undefined;
  onDrafts: (next: DraftsView) => void;
}

function FixCard({ fix, base, compact, drafts, onChange, onProblem }: { fix: Fix; base: string; compact?: boolean; drafts?: DraftHooks; onChange: (next: Fix[]) => void; onProblem: (words: string) => void }) {
  const [busy, setBusy] = useState(false);
  const ask = (kind: "blog" | "change") => {
    if (!drafts) return;
    setBusy(true);
    void call<DraftsView>("POST", `${base}/fixes/${fix.id}/draft`, { kind })
      .then(drafts.onDrafts, (error: Error) => onProblem(error.message))
      .finally(() => setBusy(false));
  };
  const draft = drafts?.draft;
  const choose = (state: "new" | "rejected" | "shipped") => {
    setBusy(true);
    void call<Fix[]>("PUT", `${base}/fixes/${fix.id}`, { state })
      .then(onChange, (error: Error) => onProblem(error.message))
      .finally(() => setBusy(false));
  };
  const details = [
    fix.siteUrl ? siteWords(fix.siteUrl) : null,
    fix.evidence.models && fix.evidence.models.length > 0 ? `Asked: ${makersWords(fix.evidence.models)}` : null,
  ].filter(Boolean);
  return (
    <li className="space-y-1.5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-hover px-1.5 py-0.5 text-[11px] font-medium text-ink-2">{KIND_LABEL[fix.kind]}</span>
        {fix.state !== "new" && <span className="rounded bg-run-soft px-1.5 py-0.5 text-[11px] font-medium text-run-ink">{STATE_LABEL[fix.state]}</span>}
        <span className="min-w-0 flex-1 font-medium break-words text-ink">{fix.title}</span>
      </div>
      <p className="text-ink-2">{fix.why}</p>
      {!compact && details.length > 0 && <p className="text-[12px] text-ink-3">{details.join(" · ")}</p>}
      {!compact && fix.old && <p className="text-[12px] text-ink-3">The newest numbers no longer show this.</p>}
      {!compact && fix.changedAt !== null && fix.state !== "new" && (
        <p className="text-[12px] text-ink-3">
          {STATE_LABEL[fix.state]} by {fix.changedBy ?? "an agent"}, {when(fix.changedAt)}
        </p>
      )}
      {!compact && drafts && draft && (
        <div className="space-y-1 rounded-lg border border-line bg-hover/40 px-3 py-2">
          <p className="text-[12px] text-ink-2">
            {draft.state === "asked"
              ? `${draft.askedBy ?? "Someone"} asked the agent for ${draft.kind === "blog" ? "a blog post" : "a draft"}, ${when(draft.askedAt)}. The agent has a card on the board for it.`
              : draft.kind === "blog"
                ? `${draft.writtenBy ?? "The agent"} wrote a blog post: "${draft.title}". It is on the Blog drafts tab.`
                : `${draft.writtenBy ?? "The agent"} drafted the change: "${draft.title}".${draft.state === "approved" ? ` ${draft.changedBy ?? "Someone"} approved it.` : ""}`}
          </p>
          {draft.kind === "change" && <DraftButtons draft={draft} base={base} groupId={drafts.groupId} onChange={drafts.onDrafts} onProblem={onProblem} />}
        </div>
      )}
      {!compact && (
        <div className="flex flex-wrap gap-2 pt-1">
          {fix.evidence.link && (
            <a className="inline-flex h-8 items-center px-1 text-[13px] font-medium text-[var(--color-focus)] underline-offset-2 hover:underline" href={fix.evidence.link} target="_blank" rel="noreferrer">
              See why in Search Console
            </a>
          )}
          {isOpen(fix) ? (
            <>
              {drafts && !draft && fix.state === "new" && (
                <>
                  {BLOG_KINDS.includes(fix.kind) && (
                    <Button dense variant="primary" icon={<FileText size={14} />} disabled={busy} onClick={() => ask("blog")}>
                      Draft a blog post
                    </Button>
                  )}
                  <Button dense variant={BLOG_KINDS.includes(fix.kind) ? "plain" : "primary"} icon={<Sparkles size={14} />} disabled={busy} onClick={() => ask("change")}>
                    Ask the agent to draft
                  </Button>
                </>
              )}
              <Button dense icon={<Check size={14} />} disabled={busy} onClick={() => choose("shipped")}>
                Mark done
              </Button>
              <Button dense icon={<X size={14} />} disabled={busy} onClick={() => choose("rejected")}>
                Reject
              </Button>
            </>
          ) : (
            <Button dense icon={<RotateCcw size={14} />} disabled={busy} onClick={() => choose("new")}>
              Open again
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function FixesTab({ base, groupId, stamp, onProblem }: { base: string; groupId: string; stamp: unknown; onProblem: (words: string) => void }) {
  const [drafts, setDrafts] = useDrafts(base, stamp, onProblem);
  // A draft that changes state changes its fix's state too, so the fixes are read again with every change of the drafts.
  const [all, setFixes] = useFixes(base, `${String(stamp)}-${JSON.stringify(drafts?.drafts.map((draft) => [draft.id, draft.state]) ?? [])}`, onProblem);
  // Chances for links have their own tab.
  const fixes = all?.filter((fix) => fix.kind !== "link-chance") ?? null;
  const draftOf = (fix: Fix) => drafts?.drafts.find((draft) => draft.fixId === fix.id && draft.state !== "rejected");
  const [shown, setShown] = useState<Shown>("open");
  if (!fixes) return <p className="text-ink-3">Reading the fixes…</p>;
  const count = (which: Shown) => fixes.filter((fix) => (which === "open" ? isOpen(fix) : fix.state === which)).length;
  const list = fixes.filter((fix) => (shown === "open" ? isOpen(fix) : fix.state === shown));
  return (
    <div className="space-y-3">
      <p className="text-ink-3">
        Visibility works out these fixes from Google's numbers and the newest AI answers, the most useful first, and your agent adds those it finds. Mark a fix done when you changed your site, or reject it when it does not
        fit.
      </p>
      <span role="tablist" aria-label="Which fixes" className="flex gap-1">
        {(
          [
            ["open", "To do"],
            ["shipped", "Done"],
            ["rejected", "Rejected"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={shown === id}
            className={`rounded-md px-2.5 py-1 ${shown === id ? "bg-hover font-medium text-ink" : "text-ink-2 hover:text-ink"}`}
            onClick={() => setShown(id)}
          >
            {label} ({count(id)})
          </button>
        ))}
      </span>
      {list.length === 0 ? (
        <p className="rounded-xl border border-line bg-panel p-4 text-ink-3">
          {shown === "open"
            ? fixes.length === 0
              ? "No fixes yet. Visibility finds them in Google's numbers and in the AI answers, once it has some."
              : "Nothing left to do. Visibility looks again after each reading."
            : shown === "shipped"
              ? "No fix is marked done."
              : "No fix is rejected."}
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-panel">
          {list.map((fix) => (
            <FixCard key={fix.id} fix={fix} base={base} drafts={{ groupId, draft: draftOf(fix), onDrafts: setDrafts }} onChange={setFixes} onProblem={onProblem} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** The 5 most useful open fixes, for the Overview tab. */
export function TopFixes({ base, stamp, onAll, onProblem }: { base: string; stamp: unknown; onAll: () => void; onProblem: (words: string) => void }) {
  const [fixes, setFixes] = useFixes(base, stamp, onProblem);
  const open = (fixes ?? []).filter((fix) => fix.kind !== "link-chance" && isOpen(fix));
  return (
    <section className="space-y-2">
      <div className="flex items-center gap-3">
        <h3 className="text-[15px] font-semibold text-ink">What to fix first</h3>
        {open.length > 0 && (
          <button className="ml-auto font-medium text-[var(--color-focus)] underline-offset-2 hover:underline" onClick={onAll}>
            See all {open.length} fixes
          </button>
        )}
      </div>
      {fixes === null ? null : open.length === 0 ? (
        <p className="text-ink-3">No fix to do now. Visibility looks again after each reading.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-panel">
          {open.slice(0, 5).map((fix) => (
            <FixCard key={fix.id} fix={fix} base={base} compact onChange={setFixes} onProblem={onProblem} />
          ))}
        </ul>
      )}
    </section>
  );
}
