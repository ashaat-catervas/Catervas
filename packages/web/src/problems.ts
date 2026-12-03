/**
 * The one notice the dashboard shows when something a person asked for failed,
 * and the rule for when it goes away.
 *
 * Until 2026-11-16 any action that worked took the notice away. Pressing Stop
 * on an agent that could not be stopped set the notice, and the list of
 * conversations, which is read again straight afterwards, worked and erased it
 * about 8 thousandths of a second later. The person saw nothing.
 *
 * Now a notice remembers which action raised it. It stays until the person
 * dismisses it, until that same action is tried again and works, or until
 * another failure takes its place.
 */
export interface Problem {
  message: string;
  /** Which action failed: the same words each time that action is tried. */
  from: string;
}

/** The notice after an action failed. The newest failure is the one shown. */
export function raised(message: string, from: string): Problem {
  return { message, from };
}

/** The notice after an action worked: gone if it was that action's own, and otherwise as it was. */
export function afterSuccess(problem: Problem | null, from: string): Problem | null {
  return problem !== null && problem.from === from ? null : problem;
}

/**
 * A name for an action that was given none: the text of its own code. Every
 * place in the dashboard that asks Catervas for something is written once, so
 * the text is the same each time the person tries the same thing, and differs
 * from the text of every other request.
 */
export function nameOf(action: () => unknown): string {
  return action.toString();
}
