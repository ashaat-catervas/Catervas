import { useEffect, useRef, useState } from "react";
import type { GroupView, KanbanCardView } from "@catervas/daemon";
import { store, useCatervas } from "./store";
import { Button, FIELD } from "./ui";

/*
 * Moving a card, with its sub-cards, or a whole board to another workspace. Only someone who is an Owner of both
 * workspaces may; Catervas checks that and says so when it refuses. Everything kept about a card goes with it, and
 * its id stays the same. The rules are on the page "Team workflows: cards inside cards".
 */

/** What moves: one card, or the whole board. */
export type WhatMoves = { card: KanbanCardView } | { wholeBoard: true; count: number };

export function MoveCards({ group, what, onDone, onClose }: { group: GroupView; what: WhatMoves; onDone: (toGroupId: string) => void; onClose: () => void }) {
  const others = useCatervas().groups.filter((each) => each.id !== group.id);
  const [to, setTo] = useState(others[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialog.current?.focus();
  }, []);
  const subs = "card" in what ? (what.card.subCards?.total ?? 0) : 0;
  const words =
    "card" in what
      ? `"${what.card.title}" moves with ${subs > 0 ? `its ${subs === 1 ? "sub-card" : `${subs} sub-cards`}, ` : ""}its comments, files and history.`
      : `All ${what.count} ${what.count === 1 ? "card" : "cards"} of this board move, with every column, comment and file.`;
  const move = async () => {
    if (!to) return;
    setBusy(true);
    try {
      const moved = await store.moveKanbanCardsTo(group.id, to, "card" in what ? { cardIds: [what.card.id] } : { wholeBoard: true });
      if (moved !== undefined) onDone(to);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onKeyDown={(event) => event.key === "Escape" && (event.stopPropagation(), onClose())}>
      <div aria-hidden className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={"card" in what ? "Move this card to another workspace" : "Move the whole board to another workspace"}
        tabIndex={-1}
        className="relative w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-5 shadow-[var(--shadow-pop)] focus:outline-none"
      >
        <h2 className="font-display text-[17px] font-semibold">{"card" in what ? "Move to another workspace" : "Move the whole board"}</h2>
        {others.length === 0 ? (
          <p className="text-[13px] text-ink-2">There is no other workspace to move it to yet.</p>
        ) : (
          <>
            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-ink-3">To the workspace</span>
              <select aria-label="Workspace to move it to" className={`${FIELD} h-9 w-full`} value={to} onChange={(event) => setTo(event.target.value)}>
                {others.map((each) => (
                  <option key={each.id} value={each.id}>
                    {each.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-[13px] leading-relaxed text-ink-2">
              {words} Columns are matched by name, and a column the other workspace lacks is added. A card given to an agent, or to someone who is not in
              the other workspace, is given to nobody there, with a comment saying who had it. You need to be an Owner of both workspaces.
            </p>
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!to || busy} onClick={() => void move()}>
            {busy ? "Moving…" : "Move"}
          </Button>
        </div>
      </div>
    </div>
  );
}
