import type { PlanStep } from "./events.js";

/**
 * What the agent a card is given to does with the card now, shown on the card itself (card kcard_4c5aa5ade1,
 * suggestion 1 on "What Linear, ClickUp and Notion teach us"), so that the board is where a person watches the work:
 *
 * - "waiting": it asked the person something in the card's conversation, an approval or a question in the chat;
 * - "working": a reply is going on in the card's conversation, or the reply ended but waits on something it started;
 * - "stuck": the agent's program stopped with a problem, or the last reply in the conversation ended in an error;
 * - "finished": the card is in the board's finished column;
 * - "idle": the agent answered and waits for nothing;
 * - "not-started": no conversation of the agent belongs to the card yet.
 *
 * They are checked in that order, so a card waiting for the person says so even while its agent is busy elsewhere.
 */
export type CardWorkState = "waiting" | "working" | "stuck" | "finished" | "idle" | "not-started";

export interface CardWork {
  state: CardWorkState;
  agent: { id: string; name: string };
  /** The agent's conversation that belongs to the card, or null when it has none yet. */
  sessionId: string | null;
  /** The agent's short list of steps, as it last reported it in that conversation; empty when it reported none. */
  steps: PlanStep[];
  /** The newest pull request the work led to, from the agent's comments on the card and then its conversation. */
  pullRequest: string | null;
  /** When the conversation last changed, in milliseconds, or null. */
  lastActive: number | null;
}

/** What the state is made from. */
export interface CardWorkFacts {
  hasConversation: boolean;
  /** An approval or a chat question waits for the person in the card's conversation. */
  asking: boolean;
  /** A reply goes on in the card's conversation, or waits on something it started. */
  busy: boolean;
  /** The agent's program stopped with a problem. A person who stopped the agent did not make it stuck. */
  agentFailed: boolean;
  /** How the last reply in the card's conversation ended, or null when none ended yet. */
  lastEnd: "done" | "cancelled" | "error" | "limit" | null;
  /** The card is in the board's finished column. */
  cardDone: boolean;
}

export function cardWorkState(facts: CardWorkFacts): CardWorkState {
  if (facts.hasConversation && facts.asking) return "waiting";
  if (facts.hasConversation && facts.busy) return "working";
  if (facts.cardDone) return "finished";
  if (!facts.hasConversation) return "not-started";
  if (facts.agentFailed || facts.lastEnd === "error" || facts.lastEnd === "limit") return "stuck";
  return "idle";
}

/** A pull request's address on GitHub, such as https://github.com/acme/site/pull/12. */
const PULL_REQUEST = /https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/\d+/g;

/** The addresses of GitHub pull requests in a text, in the order they appear, each once. */
export function pullRequestsIn(text: string): string[] {
  return [...new Set(text.match(PULL_REQUEST) ?? [])];
}
