import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquare, Plus, X } from "lucide-react";
import type { GroupView } from "@catervas/daemon";
import { DesignSystemSymbol } from "./placeSymbols";
import { ago } from "./overview";
import { call, SECTIONS, type DesignLibraryView, type DesignSystemSummary } from "./designSystemApi";

/*
 * The Design System's library (owner, 7 December 2026, card kcard_9687894a43). A workspace holds several design
 * systems, such as one for its website and one for its phone app. The app opens on this page: one card for each
 * design system, and a card that makes a new, empty one, which the person or the agent then fills. A card opens its
 * design system (DesignSystem.tsx). The page asks Catervas every few seconds whether anything changed, so a design
 * system that an agent makes or fills shows as it happens.
 */

export function DesignSystemLibrary({ group, notice, onOpen }: { group: GroupView; notice: string | null; onOpen: (systemId: string) => void }) {
  const library = `/api/groups/${encodeURIComponent(group.id)}/design-systems`;
  const [view, setView] = useState<DesignLibraryView | null>(null);
  const [problem, setProblem] = useState<string | null>(notice);
  const [busy, setBusy] = useState(false);
  const stamp = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await call<DesignLibraryView>("GET", library);
      stamp.current = next.stamp;
      setView(next);
    } catch (error) {
      setProblem((error as Error).message);
    }
  }, [library]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      try {
        const { stamp: now } = await call<{ stamp: number }>("GET", `${library}/stamp`);
        if (stamp.current !== null && now !== stamp.current) await load();
      } catch {
        // Asked again next time.
      }
      timer = setTimeout(() => void look(), document.hidden ? 15_000 : 3_000);
    };
    timer = setTimeout(() => void look(), 3_000);
    return () => clearTimeout(timer);
  }, [library, load]);

  const create = async () => {
    setBusy(true);
    try {
      const made = await call<DesignSystemSummary>("POST", library, {});
      onOpen(made.id);
    } catch (error) {
      setProblem((error as Error).message);
      setBusy(false);
    }
  };

  const now = Date.now();
  return (
    <div className="mx-auto max-w-7xl text-[13px]">
      <header className="mb-4 flex flex-wrap items-center gap-3">
        <DesignSystemSymbol size={32} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[20px] leading-7 font-semibold">Design System</h2>
          <p className="text-ink-2">The looks and voices of {group.name}. Each design system holds the colours, type, components and screens of one project or product.</p>
        </div>
      </header>
      {problem && (
        <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg bg-fail-soft px-3 py-2 text-fail-ink">
          <span className="flex-1">{problem}</span>
          <button type="button" aria-label="Close the message" onClick={() => setProblem(null)}>
            <X size={14} aria-hidden />
          </button>
        </p>
      )}
      {!view ? (
        <p className="text-ink-3">Opening the design systems…</p>
      ) : (
        <section aria-labelledby="ds-library" className="space-y-2">
          <h3 id="ds-library" className="flex items-center gap-2 text-[13px] font-semibold">
            Design systems
            <span className="tabular font-normal text-ink-3">{view.systems.length}</span>
          </h3>
          {view.systems.length === 0 && (
            <p className="max-w-prose text-pretty text-ink-2">
              No design system yet. Make one here and fill it yourself, or ask {view.agent ?? "the workspace's agent"} to make one. Agents follow a design system when they make anything people see.
            </p>
          )}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
            {view.systems.map((system) => (
              <SystemCard key={system.id} system={system} now={now} onOpen={() => onOpen(system.id)} />
            ))}
            <li>
              <button
                type="button"
                disabled={busy}
                aria-busy={busy}
                onClick={() => void create()}
                className="flex h-full min-h-[13rem] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-mid text-[13px] text-ink-2 transition-colors hover:border-line-strong hover:bg-hover hover:text-ink disabled:opacity-60"
              >
                <span className="flex size-10 items-center justify-center rounded-full border border-line bg-panel">
                  <Plus size={18} aria-hidden />
                </span>
                New design system
              </button>
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}

/** What a card says a design system holds, in the words of its sections. */
function holds(system: DesignSystemSummary): string {
  const parts = SECTIONS.flatMap((section) => {
    const count = system.counts[section.id];
    if (!count || !section.one || !section.many) return [];
    if (!["colours", "typography", "components", "mockups"].includes(section.id)) return [];
    return [`${count} ${count === 1 ? section.one : section.many}`];
  });
  return parts.length > 0 ? parts.join(" · ") : system.filled > 0 ? `${system.filled} of 12 sections` : "Empty";
}

/** One design system as a card: a strip of its colours, its name, its summary and what it holds. */
function SystemCard({ system, now, onOpen }: { system: DesignSystemSummary; now: number; onOpen: () => void }) {
  return (
    <li className="relative flex min-h-[13rem] flex-col overflow-hidden rounded-xl border border-line bg-panel/60 transition-colors hover:border-line-mid hover:bg-panel">
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-left">
        <span aria-hidden className="flex h-24 w-full border-b border-line bg-canvas/50">
          {system.colours.length > 0 ? (
            system.colours.map((colour, index) => <span key={`${colour}-${index}`} className="h-full flex-1" style={{ background: colour }} />)
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              <DesignSystemSymbol size={36} className="opacity-60" />
            </span>
          )}
        </span>
        <span className="flex flex-1 flex-col gap-1 px-4 py-3">
          <span className="truncate font-medium text-ink">{system.name}</span>
          {system.summary ? (
            <span className="line-clamp-2 text-ink-2">{system.summary}</span>
          ) : (
            <span className="text-ink-3">{system.filled === 0 ? "Nothing in it yet. Open it to fill it." : "No summary yet."}</span>
          )}
          <span className="mt-auto flex items-center gap-2 pt-2 text-[12px] text-ink-3">
            <span className="min-w-0 flex-1 truncate">
              {holds(system)} · {ago(system.changedAt, now)}
            </span>
            {system.openComments > 0 && (
              <span className="flex items-center gap-0.5 text-wait-ink" title={`${system.openComments} open comments`}>
                <MessageSquare size={11} aria-hidden />
                {system.openComments}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}
