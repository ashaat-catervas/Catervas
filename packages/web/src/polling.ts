import type { AgentView } from "@catervas/daemon";

/** How long to wait before asking the host again, in milliseconds, where it has no live connection. */
export const QUICK_MS = 1500;
export const SLOW_MS = 5000;
export const HIDDEN_MS = 15000;

/**
 * Where the host has no live connection, as the cloud host today, the dashboard asks again from time to time.
 * It asks quickly while the open agent is waking, busy or has something waiting, so that a reply shows as it
 * comes, and slowly when nothing is happening.
 */
export function pollDelay(agent: Pick<AgentView, "state" | "activity" | "waiting"> | undefined, hidden: boolean): number {
  if (hidden) return HIDDEN_MS;
  if (!agent) return SLOW_MS;
  const quiet = agent.state === "running" && agent.activity === "idle" && (agent.waiting ?? 0) === 0;
  return quiet || agent.state === "stopped" && (agent.waiting ?? 0) === 0 ? SLOW_MS : QUICK_MS;
}

/** The number after which events are to be read, or null when the agent has nothing newer than what is held. */
export function readAfter(agent: Pick<AgentView, "lastEvent">, held: number): number | null {
  return agent.lastEvent !== undefined && agent.lastEvent > held ? held : null;
}
