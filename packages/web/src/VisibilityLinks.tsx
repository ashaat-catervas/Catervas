import { useState } from "react";
import { Check, ExternalLink, Mail, PenLine, RotateCcw, X } from "lucide-react";
import { call, when } from "./visibilityApi";
import { Button } from "./ui";
import { DraftButtons, useDrafts, type Draft, type DraftsView } from "./VisibilityDrafts";
import { useFixes, type Fix } from "./VisibilityFixes";

/*
 * Visibility's Links tab (Phase 3, part 5): pages of other sites that AI answers cite while they name competitors and
 * not the product. The agent drafts one short note for a chance, and the person sends it from their own mail program.
 * Catervas sends nothing, and offers nothing in return for a link.
 */

/** The note as an address for the person's own mail program: "To:" from its first line, the subject and the text. */
export function mailtoOf(draft: Draft): string {
  const lines = (draft.noteText ?? "").split("\n");
  const to = /^to:\s*<?([^\s<>]+@[^\s<>]+)>?\s*$/i.exec(lines[0] ?? "")?.[1] ?? "";
  const body = (to ? lines.slice(1) : lines).join("\n").trim().slice(0, 1800);
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(draft.title)}&body=${encodeURIComponent(body)}`;
}

function siteOf(page: string): string {
  try {
    const url = new URL(page);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return page;
  }
}

function LinkCard({ fix, draft, base, groupId, onFixes, onDrafts, onProblem }: { fix: Fix; draft: Draft | undefined; base: string; groupId: string; onFixes: (next: Fix[]) => void; onDrafts: (next: DraftsView) => void; onProblem: (words: string) => void }) {
  const [busy, setBusy] = useState(false);
  const act = <T,>(method: string, route: string, body: unknown, then: (next: T) => void) => {
    setBusy(true);
    void call<T>(method, route, body)
      .then(then, (error: Error) => onProblem(error.message))
      .finally(() => setBusy(false));
  };
  const open = fix.state === "new" || fix.state === "drafted";
  return (
    <li className="space-y-1.5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {fix.state === "shipped" && <span className="rounded bg-run-soft px-1.5 py-0.5 text-[11px] font-medium text-run-ink">Sent</span>}
        {fix.state === "rejected" && <span className="rounded bg-hover px-1.5 py-0.5 text-[11px] font-medium text-ink-2">Rejected</span>}
        <a className="min-w-0 flex-1 font-medium break-words text-ink underline-offset-2 hover:underline" href={fix.subject} target="_blank" rel="noreferrer noopener">
          {siteOf(fix.subject)} <ExternalLink size={12} className="inline" />
        </a>
      </div>
      <p className="text-ink-2">{fix.why}</p>
      {fix.changedAt !== null && !open && (
        <p className="text-[12px] text-ink-3">
          {fix.state === "shipped" ? "Marked sent" : "Rejected"} by {fix.changedBy ?? "someone"}, {when(fix.changedAt)}
        </p>
      )}
      {open && draft && (
        <div className="space-y-1 rounded-lg border border-line px-3 py-2">
          {draft.state === "asked" ? (
            <p className="text-[12px] text-ink-2">
              {draft.askedBy ?? "Someone"} asked the agent for a note, {when(draft.askedAt)}. The agent has a card on the board for it.
            </p>
          ) : (
            <>
              <p className="text-[12px] text-ink-2">
                {draft.writtenBy ?? "The agent"} wrote a note: "{draft.title}". Read it, change it if you like, and send it from your own mail program.
              </p>
              {draft.noteText && <pre className="max-h-40 overflow-auto rounded bg-hover px-2 py-1.5 font-sans text-[12px] whitespace-pre-wrap text-ink-2">{draft.noteText}</pre>}
            </>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {draft.state === "draft" && (
              <a className="press mt-1 inline-flex h-7 items-center gap-1.5 rounded-md bg-ink px-3 text-[13px] font-medium text-canvas" href={mailtoOf(draft)}>
                <Mail size={14} /> Open in my mail program
              </a>
            )}
            <DraftButtons draft={draft} base={base} groupId={groupId} onChange={onDrafts} onProblem={onProblem} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {open && !draft && (
          <Button dense variant="primary" icon={<PenLine size={14} />} disabled={busy} onClick={() => act<DraftsView>("POST", `${base}/fixes/${fix.id}/draft`, { kind: "note" }, onDrafts)}>
            Draft a note
          </Button>
        )}
        {open ? (
          <>
            <Button dense icon={<Check size={14} />} disabled={busy} onClick={() => act<Fix[]>("PUT", `${base}/fixes/${fix.id}`, { state: "shipped" }, onFixes)}>
              Mark sent
            </Button>
            <Button dense icon={<X size={14} />} disabled={busy} onClick={() => act<Fix[]>("PUT", `${base}/fixes/${fix.id}`, { state: "rejected" }, onFixes)}>
              Reject
            </Button>
          </>
        ) : (
          <Button dense icon={<RotateCcw size={14} />} disabled={busy} onClick={() => act<Fix[]>("PUT", `${base}/fixes/${fix.id}`, { state: "new" }, onFixes)}>
            Open again
          </Button>
        )}
      </div>
    </li>
  );
}

export function LinksTab({ base, groupId, stamp, onProblem }: { base: string; groupId: string; stamp: unknown; onProblem: (words: string) => void }) {
  const [drafts, setDrafts] = useDrafts(base, stamp, onProblem);
  const [all, setFixes] = useFixes(base, `${String(stamp)}-${JSON.stringify(drafts?.drafts.map((draft) => [draft.id, draft.state]) ?? [])}`, onProblem);
  if (!all || !drafts) return <p className="text-ink-3">Reading the chances for links…</p>;
  const chances = all.filter((fix) => fix.kind === "link-chance");
  const open = chances.filter((fix) => fix.state === "new" || fix.state === "drafted");
  const done = chances.filter((fix) => fix.state === "shipped" || fix.state === "rejected");
  const draftOf = (fix: Fix) => drafts.drafts.find((draft) => draft.fixId === fix.id && draft.state !== "rejected");
  return (
    <div className="space-y-3">
      <p className="text-ink-3">
        These pages of other sites are cited by AI assistants, which name your competitors there but not you, or your agent found them. A short, honest note to a page's owner can earn a
        mention. Visibility never sends anything, and never offers money, a gift or a link in return. You send each note yourself, from your own mail program.
      </p>
      {open.length === 0 ? (
        <p className="rounded-xl border border-line bg-panel p-4 text-ink-3">
          {chances.length === 0 ? "No chances yet. Visibility finds them in the pages that AI answers cite, once it has asked the AI assistants, and your agent adds those it finds." : "No chance is open now."}
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-panel">
          {open.map((fix) => (
            <LinkCard key={fix.id} fix={fix} draft={draftOf(fix)} base={base} groupId={groupId} onFixes={setFixes} onDrafts={setDrafts} onProblem={onProblem} />
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium text-ink-2">Sent or rejected ({done.length})</summary>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-panel">
            {done.map((fix) => (
              <LinkCard key={fix.id} fix={fix} draft={undefined} base={base} groupId={groupId} onFixes={setFixes} onDrafts={setDrafts} onProblem={onProblem} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
