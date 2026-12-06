import type { LoopRunView, LoopTemplateView, LoopView } from "@catervas/daemon";

/**
 * The words and small sums of the Loops tab, kept apart from the screen so that the tests can cover them. A loop is
 * work an agent repeats round after round, until a yes-or-no question after a round is answered no.
 */

/** A loop being written or changed on the tab, as its fields hold it. */
export interface LoopDraft {
  name: string;
  work: string;
  goOn: string;
  /** Whether the loop has limits of its own, rather than those of Settings. */
  ownLimits: boolean;
  /** As typed, so that a half-typed number is kept while the person types. */
  rounds: string;
  hours: string;
  effort: string;
  /** "each": a new conversation for each round; "one": one conversation for all rounds. */
  conversations: "each" | "one";
}

/** A new loop: the person's example from the page "Product Ideas", ready to change. */
export function emptyLoop(defaults: { rounds: number; minutes: number }): LoopDraft {
  return {
    name: "",
    work: "",
    goOn: "",
    ownLimits: false,
    rounds: String(defaults.rounds),
    hours: hoursText(defaults.minutes),
    effort: "agent",
    conversations: "each",
  };
}

export function draftOfLoop(loop: LoopView): LoopDraft {
  return {
    name: loop.name,
    work: loop.work,
    goOn: loop.goOn,
    ownLimits: loop.rounds !== null || loop.minutes !== null,
    rounds: String(loop.rounds ?? loop.limits.rounds),
    hours: hoursText(loop.minutes ?? loop.limits.minutes),
    effort: loop.effort,
    conversations: loop.conversations,
  };
}

/** Minutes as hours for a field, such as "2" or "1.5". */
export function hoursText(minutes: number): string {
  const hours = minutes / 60;
  return Number.isInteger(hours) ? String(hours) : String(Math.round(hours * 100) / 100);
}

/** What a draft is saved as, or the sentence that says what to fix. */
export function loopToSave(
  draft: LoopDraft,
): { save: { name: string; work: string; goOn: string; rounds: number | null; minutes: number | null; effort: string; conversations: "each" | "one" } } | { problem: string } {
  if (draft.name.trim() === "") return { problem: "Give the loop a name." };
  if (draft.work.trim() === "") return { problem: "Write what the agent does each round." };
  if (draft.goOn.trim() === "") return { problem: "Write the yes-or-no question the agent answers after each round." };
  let rounds: number | null = null;
  let minutes: number | null = null;
  if (draft.ownLimits) {
    const limits = limitsOf(draft.rounds, draft.hours);
    if ("problem" in limits) return limits;
    ({ rounds, minutes } = limits);
  }
  return { save: { name: draft.name.trim(), work: draft.work.trim(), goOn: draft.goOn.trim(), rounds, minutes, effort: draft.effort, conversations: draft.conversations } };
}

/** Rounds and hours as typed, as the numbers they are saved as, or the sentence that says what to fix. */
export function limitsOf(roundsText: string, hoursTyped: string): { rounds: number; minutes: number } | { problem: string } {
  const rounds = Number(roundsText.trim());
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 500) return { problem: "Rounds must be a whole number from 1 to 500." };
  const hours = Number(hoursTyped.trim().replace(",", "."));
  const minutes = Math.round(hours * 60);
  if (!Number.isFinite(hours) || minutes < 1 || minutes > 24 * 60) return { problem: "Hours of work must be a number above 0 and at most 24, such as 2 or 1.5." };
  return { rounds, minutes };
}

/** Whether two drafts are the same, so that Save is offered only when something changed. */
export function sameLoopDraft(a: LoopDraft, b: LoopDraft): boolean {
  return (Object.keys(a) as (keyof LoopDraft)[]).every((key) => a[key] === b[key]);
}

/** A length of work in words, such as "40 minutes" or "1 hour 20 minutes". */
export function workedWords(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "less than a minute";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [hours > 0 ? (hours === 1 ? "1 hour" : `${hours} hours`) : "", rest > 0 ? (rest === 1 ? "1 minute" : `${rest} minutes`) : ""];
  return parts.filter(Boolean).join(" ");
}

/** How a loop stands, in a few words for its row, and the tone of its label. */
export function loopStateWords(loop: LoopView): { words: string; tone: "run" | "wait" | "idle" | "fail" | "done" } {
  if (loop.state === "running") return { words: loop.run?.stopAfterRound ? "Stopping after this round" : "Running", tone: "run" };
  if (loop.state === "waiting") return { words: "Waiting for the agent", tone: "wait" };
  if (loop.state === "asking") return { words: "Waiting for you", tone: "wait" };
  if (loop.last?.state === "failed") return { words: "Failed", tone: "fail" };
  if (loop.last?.state === "done") return { words: "Finished", tone: "done" };
  return { words: "Stopped", tone: "idle" };
}

/** The line under a loop's name: where its run is, or how its last one ended. */
export function loopRunLine(loop: LoopView): string {
  const run: LoopRunView | null = loop.run ?? loop.last;
  if (!run) return `Not run yet. It asks you whether to go on after ${loop.limits.words}.`;
  const rounds = run.round === 1 ? "1 round" : `${run.round} rounds`;
  if (loop.run) {
    if (loop.state === "waiting") return loop.run.reason ?? "Waiting for the agent to be free.";
    if (loop.state === "asking") {
      return loop.run.waitingFor === "failed"
        ? `Round ${run.round} could not be done. Answer in Waiting on you or in its conversation: try again, or stop.`
        : `It reached its limit after ${rounds}. Answer in Waiting on you or in its conversation: go on, or stop.`;
    }
    return `Round ${run.round}, ${workedWords(run.workedMs)} of work so far.`;
  }
  const how = run.state === "done" ? "Finished" : run.state === "failed" ? "Failed" : "Stopped";
  return `${how} after ${rounds} and ${workedWords(run.workedMs)} of work${run.reason ? `. ${run.reason}` : "."}`;
}

/** The choices of how a loop's rounds use conversations. */
export const CONVERSATION_CHOICES = [
  { value: "each", label: "A new conversation for each round" },
  { value: "one", label: "One conversation for all rounds" },
] as const;

/**
 * The rounds of a run to link to their conversations: the newest ones, at most `most`, and how many earlier rounds
 * are left out. Empty when every round went on in one conversation.
 */
export function roundLinks(run: LoopRunView | null, most = 8): { shown: { round: number; sessionId: string }[]; hidden: number } {
  const rounds = run?.rounds ?? [];
  return { shown: rounds.slice(-most), hidden: Math.max(0, rounds.length - most) };
}

/** The effort choices of a loop: as the agent is set, then the levels its harness offers. */
export function effortChoices(loop: Pick<LoopView, "efforts"> | null): { value: string; label: string }[] {
  return [{ value: "agent", label: "As the agent is set" }, ...(loop?.efforts ?? [])];
}

/** A template's words with its setup questions answered: each answer replaces its {key}. An empty answer keeps the key, for the person to see. */
export function fillTemplate(text: string, answers: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const answer = answers[key]?.trim();
    return answer ? answer : whole;
  });
}

/** The answers a template starts with. */
export function templateAnswers(template: LoopTemplateView): Record<string, string> {
  return Object.fromEntries(template.questions.map((question) => [question.key, question.answer]));
}

/**
 * A new loop's draft from a template, as Linear makes a separate draft from a loop template that the person reviews
 * before creating the loop. Its own limits are kept only when the template has some.
 */
export function draftFromTemplate(template: LoopTemplateView, answers: Record<string, string>, defaults: { rounds: number; minutes: number }): LoopDraft {
  const own = template.rounds !== null || template.minutes !== null;
  return {
    name: template.name,
    work: fillTemplate(template.work, answers),
    goOn: fillTemplate(template.goOn, answers),
    ownLimits: own,
    rounds: String(template.rounds ?? defaults.rounds),
    hours: hoursText(template.minutes ?? defaults.minutes),
    effort: template.effort,
    conversations: "each",
  };
}

/** Whether every setup question has an answer. */
export function answered(template: LoopTemplateView, answers: Record<string, string>): boolean {
  return template.questions.every((question) => (answers[question.key] ?? "").trim() !== "");
}
