import { useCallback, useEffect, useRef, useState } from "react";
import { applyChange, parseDesign, type Design, type DesignChange } from "@catervas/core";

export { inverseOf } from "@catervas/core";
import type { WorkspaceItem } from "@catervas/daemon";
import { store } from "./store";

export type DesignSaveStatus = "saved" | "saving" | "failed";

/**
 * Keep open slides or an open creative and the daemon in step.
 *
 * A design is not saved whole. Each change by hand is sent as the same small
 * change an agent's tools make, and the daemon applies it to the newest
 * version. So a change by the owner and a change by an agent to different
 * pieces both stay, and there is never a choice between two versions.
 *
 * A change shows on screen at once and is sent in the order it was made. What
 * the daemon answers is what is kept, and the screen follows it.
 */
export function useDesign(itemId: string) {
  const [item, setItem] = useState<WorkspaceItem | null>(null);
  const [design, setDesign] = useState<Design | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<DesignSaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);

  const revision = useRef(0);
  const current = useRef<Design | null>(null);
  /** The changes are sent one after another, so that they arrive in the order they were made. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** How many changes have been made here and not yet answered. */
  const waiting = useRef(0);
  /** The newest version that arrived while a change made here was on its way. */
  const deferred = useRef<WorkspaceItem | null>(null);

  const take = useCallback((next: WorkspaceItem) => {
    const parsed = parseDesign(next.content);
    if (!parsed) {
      setError("It was saved in a form Catervas cannot show.");
      return;
    }
    revision.current = next.revision;
    current.current = parsed;
    setItem(next);
    setDesign(parsed);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setItem(null);
    setDesign(null);
    setError(null);
    current.current = null;
    revision.current = 0;
    store.loadItem(itemId).then(
      (loaded) => !cancelled && take(loaded),
      (failure) => !cancelled && setError((failure as Error).message),
    );
    const stop = store.onItem((next) => {
      if (next.id !== itemId || next.revision <= revision.current) return;
      // While changes made here are on their way, the answer to the last of them
      // brings the newest version, the agent's change included.
      if (waiting.current > 0) {
        // It is looked at again once those changes are answered, in case it is newer than their answer.
        deferred.current = next;
        return;
      }
      take(next);
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [itemId, take]);

  /** Make a change: show it at once, then send it. False when the design cannot hold it. */
  const change = useCallback(
    (next: DesignChange): boolean => {
      if (!current.current) return false;
      try {
        current.current = applyChange(current.current, next).design;
      } catch (failure) {
        setSaveError((failure as Error).message);
        setStatus("failed");
        return false;
      }
      setDesign(current.current);
      waiting.current++;
      setStatus("saving");
      queue.current = queue.current.then(async () => {
        try {
          const saved = await store.changeDesign(itemId, next);
          waiting.current--;
          revision.current = saved.revision;
          if (waiting.current === 0) {
            const later = deferred.current;
            deferred.current = null;
            take(later && later.revision > saved.revision ? later : saved);
            setSaveError(null);
            setStatus("saved");
          }
        } catch (failure) {
          waiting.current--;
          setSaveError((failure as Error).message);
          setStatus("failed");
          // The screen may now show a change that was not kept, so it goes back to what is.
          const fresh = await store.loadItem(itemId).catch(() => null);
          if (fresh && waiting.current === 0) take(fresh);
        }
      });
      return true;
    },
    [itemId, take],
  );

  /** Put back what an agent last changed, or keep it and stop pointing at it. The answer is the newest version. */
  const settle = useCallback(
    async (how: "undo" | "keep") => {
      try {
        const saved = await (how === "undo" ? store.undoAgentChange(itemId) : store.keepAgentChange(itemId));
        if (waiting.current === 0) take(saved);
      } catch (failure) {
        setSaveError((failure as Error).message);
        setStatus("failed");
      }
    },
    [itemId, take],
  );

  return { item, design, error, status, saveError, change, settle };
}
