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
  return quietAgent(agent) ? SLOW_MS : QUICK_MS;
}

/** Whether an agent is doing nothing a person waits to see: running and idle, or stopped, with nothing waiting. */
function quietAgent(agent: Pick<AgentView, "state" | "activity" | "waiting">): boolean {
  const nothingWaiting = (agent.waiting ?? 0) === 0;
  return nothingWaiting && ((agent.state === "running" && agent.activity === "idle") || agent.state === "stopped");
}

/**
 * The wait before the next look, or null for none. Where every workspace's live connection is open, as in the
 * cloud, the connections bring the agents' changes and the notices, so the dashboard asks only for the open agent's
 * chat while that agent works, wakes or has something waiting, and asks nothing at all while it is quiet. Once the
 * open agent's chat also comes over its workspace's connection (`followed`), it asks nothing even while the agent
 * works. A change to the agent that comes over the connection makes it look again (scaling study, step 3).
 */
export function nextPoll(
  agent: Pick<AgentView, "state" | "activity" | "waiting"> | undefined,
  hidden: boolean,
  streamsLive: boolean,
  followed = false,
): number | null {
  if (!streamsLive) return pollDelay(agent, hidden);
  if (!agent || followed || quietAgent(agent)) return null;
  return hidden ? HIDDEN_MS : QUICK_MS;
}

/** The number after which events are to be read, or null when the agent has nothing newer than what is held. */
export function readAfter(agent: Pick<AgentView, "lastEvent">, held: number): number | null {
  return agent.lastEvent !== undefined && agent.lastEvent > held ? held : null;
}
