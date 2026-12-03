import { z } from "zod";

/*
 * Questions an agent asks the person inside its chat, with ask_in_chat (owner, 26 November 2026): a card in the
 * conversation with choices to pick one, choices to pick several, or yes and no. Since the evening of that day
 * Waiting on you lists them too, until they are answered. The person answers on the card in either place, and the
 * answers reach the agent as the person's next message in the same conversation.
 */

/** At most this many questions on one card, answered together. */
export const MAX_CHAT_QUESTIONS = 4;
/** At most this many choices for one question. */
export const MAX_CHAT_CHOICES = 8;
/** The longest a question may be. */
export const MAX_QUESTION_LENGTH = 300;
/** The longest a choice may be. */
export const MAX_CHOICE_LENGTH = 120;
/** The longest a person's own answer may be. */
export const MAX_OWN_ANSWER_LENGTH = 2000;

/** One question on the card. A yes-or-no question has the choices "Yes" and "No". */
export const ChatQuestion = z.object({
  question: z.string(),
  kind: z.enum(["choice", "yes-no"]),
  choices: z.array(z.string()),
  /** True when the person may pick several choices. */
  multiple: z.boolean(),
});
export type ChatQuestion = z.infer<typeof ChatQuestion>;

/** The person's answer to one question: the choices picked, and their own words when they wrote some. */
export const ChatAnswer = z.object({
  picked: z.array(z.string()),
  own: z.string().nullable(),
});
export type ChatAnswer = z.infer<typeof ChatAnswer>;

const YES_NO = ["Yes", "No"];

/**
 * Read the questions an agent gave to ask_in_chat, or throw a sentence that tells the agent what to fix. Each
 * question needs words; a choice question needs two or more different choices; a yes-or-no question gets "Yes"
 * and "No" whatever was given.
 */
export function readChatQuestions(given: unknown): ChatQuestion[] {
  if (!Array.isArray(given) || given.length === 0) throw new Error('"questions" must be a list of one or more questions.');
  if (given.length > MAX_CHAT_QUESTIONS) throw new Error(`Ask at most ${MAX_CHAT_QUESTIONS} questions at once.`);
  return given.map((each, index) => {
    const which = given.length > 1 ? `Question ${index + 1}` : "The question";
    if (typeof each !== "object" || each === null) throw new Error(`${which} must have "question" and "kind".`);
    const raw = each as Record<string, unknown>;
    const question = typeof raw.question === "string" ? raw.question.trim() : "";
    if (question === "") throw new Error(`${which} has no words: give "question".`);
    if (question.length > MAX_QUESTION_LENGTH) throw new Error(`${which} is too long: keep it to ${MAX_QUESTION_LENGTH} characters.`);
    if (raw.kind === "yes-no") return { question, kind: "yes-no", choices: YES_NO, multiple: false };
    if (raw.kind !== "choice") throw new Error(`${which} needs "kind": "choice" or "yes-no".`);
    const choices = Array.isArray(raw.choices)
      ? [...new Set(raw.choices.filter((choice): choice is string => typeof choice === "string").map((choice) => choice.trim()).filter(Boolean))]
      : [];
    if (choices.length < 2) throw new Error(`${which} needs two or more different "choices".`);
    if (choices.length > MAX_CHAT_CHOICES) throw new Error(`${which} has too many choices: give at most ${MAX_CHAT_CHOICES}.`);
    const long = choices.find((choice) => choice.length > MAX_CHOICE_LENGTH);
    if (long) throw new Error(`A choice of ${which.toLowerCase()} is too long: keep each to ${MAX_CHOICE_LENGTH} characters.`);
    return { question, kind: "choice", choices, multiple: raw.multiple === true };
  });
}

/**
 * Check the person's answers against the questions, or throw a sentence that says what is missing. Every
 * question needs an answer: a choice it offers, or the person's own words. A question that takes one choice
 * takes only one.
 */
export function readChatAnswers(questions: readonly ChatQuestion[], given: unknown): ChatAnswer[] {
  if (!Array.isArray(given) || given.length !== questions.length) throw new Error("Answer every question.");
  return questions.map((question, index) => {
    const raw = (typeof given[index] === "object" && given[index] !== null ? given[index] : {}) as Record<string, unknown>;
    const picked = Array.isArray(raw.picked) ? raw.picked.filter((choice): choice is string => typeof choice === "string") : [];
    if (picked.some((choice) => !question.choices.includes(choice))) throw new Error("One of the answers is not a choice the question offers.");
    if (!question.multiple && picked.length > 1) throw new Error(`Pick one answer for “${question.question}”.`);
    const own = typeof raw.own === "string" && raw.own.trim() !== "" ? raw.own.trim().slice(0, MAX_OWN_ANSWER_LENGTH) : null;
    if (picked.length === 0 && own === null) throw new Error(`Answer “${question.question}”.`);
    return { picked: [...new Set(picked)], own };
  });
}

/** One answer in words, as the person would say it: the choices picked, then their own words. */
export function answerWords(answer: ChatAnswer): string {
  return [answer.picked.join(", "), answer.own ?? ""].filter((part) => part !== "").join(". ");
}

/** The message that carries the answers to the agent, as the person's next message in the conversation. */
export function answersMessage(questions: readonly ChatQuestion[], answers: readonly ChatAnswer[]): string {
  if (questions.length === 1) return `${questions[0]!.question}\n${answerWords(answers[0]!)}`;
  return questions.map((question, index) => `${question.question}\n${answerWords(answers[index]!)}`).join("\n\n");
}

/**
 * The questions as text, for Discord and Slack, which show no card: each question with its choices, then a line
 * that asks for the answer in words. `strong` marks words as bold in the service's own way.
 */
export function questionsInWords(questions: readonly ChatQuestion[], strong: (words: string) => string): string {
  const lines = questions.map((question) => {
    const choices = question.kind === "yes-no" ? "Yes or no" : `${question.choices.join(" · ")}${question.multiple ? " (one or more)" : ""}`;
    return `${strong(questions.length === 1 ? "Question:" : "Question")} ${question.question}\n${choices}`;
  });
  return `${lines.join("\n\n")}\n\nAnswer here in words, or on the card in Catervas.`;
}
