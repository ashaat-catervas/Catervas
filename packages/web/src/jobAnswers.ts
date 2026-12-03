/*
 * The plain logic for a question from a job's Ask a person step: telling it
 * apart from an agent asking to use a tool, and reading its words. Kept apart
 * from the screens so that it can be tested without a browser.
 */

/** What the id of a question from a job's Ask a person step starts with. The daemon makes these ids. */
const JOB_QUESTION = "catervas-job-";

/** Whether a question comes from a job's Ask a person step, rather than from an agent wanting to use a tool. */
export function isJobQuestion(id: string): boolean {
  return id.startsWith(JOB_QUESTION);
}

/**
 * A job's question split into its parts. The daemon words it to follow an
 * agent's name, as "ask you, for the job "Name": the question", with what the
 * agent reported after a blank line.
 */
export function jobQuestionParts(text: string): { job: string | null; question: string; reported: string | null; loop?: true } {
  const [first = "", ...rest] = text.split("\n\n");
  // A loop that stops to ask whether to go on words its question the same way, "for the loop".
  const match = /^ask you, for the (job|loop) "(.*?)": ([^]*)$/.exec(first);
  return {
    job: match ? match[2]! : null,
    question: match ? match[3]! : first,
    reported: rest.length > 0 ? rest.join("\n\n") : null,
    ...(match?.[1] === "loop" && { loop: true as const }),
  };
}

/** What a job's or a loop's question is about, after "asks you", such as ', for the job “Blog writer”', or nothing. */
export function questionAbout(parts: { job: string | null; loop?: true }): string {
  return parts.job ? `, for the ${parts.loop ? "loop" : "job"} “${parts.job}”` : "";
}

/** What the person chose, in words, once a job's question is answered. */
export function jobAnswerWords(choice: string | null, loop = false): string {
  // A loop asks whether to go on: its answers are Go on (or Try again) and Stop.
  if (loop && choice === "approve") return "You said to go on";
  if (loop && choice === "reject") return "You stopped it";
  if (choice === "approve") return "You approved";
  if (choice === "changes") return "You asked for changes";
  if (choice === "reject") return "You rejected";
  return "The question was withdrawn";
}
