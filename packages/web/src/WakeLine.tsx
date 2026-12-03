import { useEffect, useState } from "react";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import type { AgentView } from "@catervas/daemon";
import { useCatervas } from "./store";
import { SLOW_WAKE_MS, wakeWords } from "./wake";

/**
 * The sentence beside the controls of an agent in the cloud while it is being woken: that the cloud is starting it,
 * then that it is taking longer than usual, or that it failed and what to do. A screen reader reads each change out.
 * Nothing shows for an agent that is not being woken, and so never for one on a person's own computer.
 */
export function WakeLine({ agent, className = "" }: { agent: Pick<AgentView, "id" | "name">; className?: string }) {
  const wake = useCatervas().wakes[agent.id];
  const [now, setNow] = useState(() => Date.now());
  // Look again when a wake would become slow, so that the sentence changes then.
  useEffect(() => {
    if (!wake || wake.failed !== null) return;
    const left = wake.since + SLOW_WAKE_MS - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), left + 50);
    return () => clearTimeout(timer);
  }, [wake]);
  // The polite live region stays in the page, so that its first sentence is read out as well as later ones.
  const words = wake ? wakeWords(agent.name, wake, Math.max(now, Date.now())) : null;
  return (
    <p
      role="status"
      aria-live="polite"
      className={
        words === null
          ? "sr-only"
          : `fade-in flex items-start gap-2 ${className} text-[13px] ${words.kind === "failed" ? "text-fail-ink" : "text-ink-2"}`
      }
    >
      {words !== null && (
        <>
          {words.kind === "failed" ? (
            <TriangleAlert size={14} aria-hidden className="mt-[3px] shrink-0" />
          ) : (
            <LoaderCircle size={14} aria-hidden className="mt-[3px] shrink-0 animate-spin motion-reduce:animate-none" />
          )}
          <span className="min-w-0 text-pretty">{words.text}</span>
        </>
      )}
    </p>
  );
}
