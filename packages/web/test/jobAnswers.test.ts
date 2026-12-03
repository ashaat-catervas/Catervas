import { describe, expect, it } from "vitest";
import { isJobQuestion, jobAnswerWords, jobQuestionParts } from "../src/jobAnswers.js";

describe("a question from a job's Ask a person step", () => {
  it("is told apart from an agent asking to use a tool, by its id", () => {
    expect(isJobQuestion("catervas-job-3f9a")).toBe(true);
    expect(isJobQuestion("perm_3")).toBe(false);
    // A question Catervas asks for an agent, such as before deleting a document, is not a job's.
    expect(isJobQuestion("catervas-ask-3f9a")).toBe(false);
  });

  it("is read as the job, the question and what the agent reported", () => {
    expect(
      jobQuestionParts('ask you, for the job "Blog writer": May it be published?\n\nWhat it reported for "Write": Wrote the post.\n\nIt is 600 words.'),
    ).toEqual({ job: "Blog writer", question: "May it be published?", reported: 'What it reported for "Write": Wrote the post.\n\nIt is 600 words.' });
    // A question over several lines, with nothing reported yet.
    expect(jobQuestionParts('ask you, for the job "A "quoted" name": First line.\nSecond line.')).toEqual({
      job: 'A "quoted" name',
      question: "First line.\nSecond line.",
      reported: null,
    });
  });

  it("is shown whole when it is not worded as expected", () => {
    expect(jobQuestionParts("something else")).toEqual({ job: null, question: "something else", reported: null });
  });

  it("says what the person chose", () => {
    expect([jobAnswerWords("approve"), jobAnswerWords("changes"), jobAnswerWords("reject"), jobAnswerWords(null)]).toEqual([
      "You approved",
      "You asked for changes",
      "You rejected",
      "The question was withdrawn",
    ]);
  });
});

describe("a loop's question whether to go on", () => {
  it("is read like a job's, and says it is about the loop", async () => {
    const { jobQuestionParts, questionAbout } = await import("../src/jobAnswers.js");
    const parts = jobQuestionParts('ask you, for the loop "Clear the board": it has reached its limit. Should it go on?\n\nWhat it reported last: Card 4 is done.');
    expect(parts).toEqual({ job: "Clear the board", question: "it has reached its limit. Should it go on?", reported: "What it reported last: Card 4 is done.", loop: true });
    expect(questionAbout(parts)).toBe(", for the loop “Clear the board”");
    expect(questionAbout(jobQuestionParts('ask you, for the job "Blog": Publish?'))).toBe(", for the job “Blog”");
    expect(questionAbout(jobQuestionParts("something else"))).toBe("");
    const { jobAnswerWords } = await import("../src/jobAnswers.js");
    expect(jobAnswerWords("approve", true)).toBe("You said to go on");
    expect(jobAnswerWords("reject", true)).toBe("You stopped it");
    expect(jobAnswerWords("approve")).toBe("You approved");
  });
});
