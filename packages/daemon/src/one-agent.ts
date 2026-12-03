import type { AgentSpec } from "@catervas/core";
import { CatervasError } from "./errors.js";

/**
 * A workspace holds one agent that the person talks to (owner, 26 November 2026). Beside it, it may hold any
 * number of agents that only run jobs, which have no chat of their own. A workspace made before this rule may
 * still hold several agents the person talks to: they keep working, but no other one can be added, and none of
 * them can stop only running jobs, until only one is left.
 */
export const ONE_AGENT_RULE =
  "A workspace holds one agent that you talk to, beside any number of agents that only run jobs.";

/**
 * Refuse to put one more agent that the person talks to in a workspace that already has one. `members` are the
 * workspace's agents as they are now; `except` is the agent being changed, which does not count against itself.
 */
export function refuseSecondAgent(workspaceName: string, members: AgentSpec[], jobsOnly: boolean, except?: string): void {
  if (jobsOnly) return;
  const other = members.find((member) => member.id !== except && !member.jobsOnly);
  if (!other) return;
  throw new CatervasError(
    409,
    `"${workspaceName}" already has its agent, ${other.name}. ${ONE_AGENT_RULE} Make an agent that only runs jobs, or make the new agent in another workspace.`,
  );
}
