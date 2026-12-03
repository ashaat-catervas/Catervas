import type { GoalState } from "@catervas/core";
import type { AgentView } from "@catervas/daemon";

/*
 * The plain logic behind a workspace's goal and its one agent: how the goal
 * stands in a few words, which agent of a workspace the person talks to, and
 * why another such agent cannot be made there. Kept apart from the screen so
 * that it can be tested without a browser.
 */

/**
 * The rule the service keeps (ONE_AGENT_RULE in packages/daemon/src/one-agent.ts), said the same way here. It is
 * written out rather than imported, so that the page does not take in the service's code.
 */
export const ONE_AGENT_RULE = "A workspace holds one agent that you talk to, beside any number of agents that only run jobs.";

/** How the goal stands, in a word or two, with the state colour that goes with it. */
export function goalWords(state: GoalState): { words: string; tone: "run" | "work" | "wait" | "fail" | "idle" } {
  switch (state) {
    case "working":
      return { words: "Being worked on", tone: "work" };
    case "done":
      return { words: "Reached", tone: "run" };
    case "blocked":
      return { words: "Needs you", tone: "wait" };
    default:
      return { words: "Not started", tone: "idle" };
  }
}

type Agent = Pick<AgentView, "id" | "name" | "jobsOnly" | "group">;

/**
 * The agents of a workspace that the person talks to: those in it that do not only run jobs. A workspace made
 * before it could hold only one may still hold several.
 */
export function chatAgentsIn<T extends Agent>(groupId: string, agents: T[]): T[] {
  return agents.filter((agent) => agent.group?.id === groupId && !agent.jobsOnly);
}

/**
 * Why no other agent the person talks to can be made in a workspace, or null when one can. `except` is an agent
 * being changed, which does not count against itself. With `workspace`, the sentence names the workspace, for a
 * place where it was chosen from several.
 */
export function oneAgentRefusal(groupId: string | null, agents: Agent[], options: { except?: string; workspace?: string } = {}): string | null {
  if (groupId === null) return null;
  const other = chatAgentsIn(groupId, agents).find((agent) => agent.id !== options.except);
  if (!other) return null;
  const which = options.workspace ? `The workspace “${options.workspace}”` : "This workspace";
  return `${which} already has its agent, ${other.name}. ${ONE_AGENT_RULE}`;
}
