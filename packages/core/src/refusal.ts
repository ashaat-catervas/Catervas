/** What a person is told when a request is refused and no rule of ours says why. */
export const NOT_UNDERSTOOD = "The request was not understood.";

/**
 * The sentence to show a person when what they sent breaks a rule.
 *
 * Each rule in the shared code that a person can break by typing, such as the
 * one for names, carries its own sentence: "Use letters, digits, spaces, dots
 * and dashes." Until 2026-11-16 the dashboard never saw it, because every
 * refusal was answered with "The request was not understood.", whatever the
 * reason.
 *
 * The sentences written for people are whole sentences that end with a full
 * stop. The ones the checking library makes by itself ("Invalid input: expected
 * string, received number") are for programmers and do not, so that is how the
 * two are told apart. The first sentence written for people is given; when
 * there is none, the general one is.
 */
export function refusalSentence(issues: readonly { message: string }[]): string {
  for (const issue of issues) {
    const message = issue.message.trim();
    if (/^\p{Lu}.*[.?]$/su.test(message)) return message;
  }
  return NOT_UNDERSTOOD;
}
