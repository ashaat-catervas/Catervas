import type { CardWork, CardWorkState, PlanStep } from "@catervas/core";
import type { Status } from "./ui";

/** How a card shows what its agent does with it (card kcard_4c5aa5ade1): the words beside the dot, and the dot. */
export function cardWorkStatus(state: CardWorkState): Status {
  switch (state) {
    case "waiting":
      return { label: "Waiting for your answer", tone: "wait", pulse: false };
    case "working":
      return { label: "Working on it", tone: "work", pulse: true };
    case "stuck":
      return { label: "Stuck", tone: "fail", pulse: false };
    case "finished":
      return { label: "Finished", tone: "run", pulse: false };
    case "idle":
      return { label: "Replied, and waits for nothing", tone: "idle", pulse: false };
    case "not-started":
      return { label: "Not started", tone: "idle", pulse: false };
  }
}

/**
 * The mark on a card's tile in the board's columns (card kcard_669f08a4a7): only for the states that ask for the
 * person's attention or show that work goes on, in short words. Other states show no mark, and the tile shows the
 * agent's own state as before. "Not started" is left out because a card worked on from another conversation, such as
 * a loop's, has no conversation of its own and would say "not started" while its agent works on it.
 */
export function cardTileMark(state: CardWorkState | undefined): Status | null {
  switch (state) {
    case "waiting":
      return { label: "Waiting for you", tone: "wait", pulse: false };
    case "working":
      return { label: "Working", tone: "work", pulse: true };
    case "stuck":
      return { label: "Stuck", tone: "fail", pulse: false };
    default:
      return null;
  }
}

/** The sentence under the agent's name, which says what the person can do. */
export function cardWorkHint(work: CardWork): string | null {
  switch (work.state) {
    case "waiting":
      return `${work.agent.name} asked you something in the card's conversation. Answer it there or on Waiting on you.`;
    case "stuck":
      return `The last reply did not finish. Open the conversation to see what went wrong.`;
    case "not-started":
      return `${work.agent.name} has no conversation for this card yet.`;
    default:
      return null;
  }
}

/** How many of the steps are done, as "2 of 5 steps done", or null when the agent listed none. */
export function stepsDone(steps: PlanStep[]): string | null {
  if (steps.length === 0) return null;
  const done = steps.filter((step) => step.status === "done").length;
  return `${done} of ${steps.length} ${steps.length === 1 ? "step" : "steps"} done`;
}

/** A pull request's address in short, as "acme/site #12", or the address itself when it is not GitHub's. */
export function pullRequestName(address: string): string {
  const found = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/.exec(address);
  return found ? `${found[1]}/${found[2]} #${found[3]}` : address;
}
