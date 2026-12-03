import { describe, expect, it } from "vitest";
import { answersMessage, questionsInWords, readChatAnswers, readChatQuestions } from "../src/chat-questions.js";

describe("questions an agent asks in its chat", () => {
  it("reads choices, trims and drops repeats, and gives yes and no to a yes-or-no question", () => {
    expect(readChatQuestions([{ question: " Colour? ", kind: "choice", choices: ["Blue", " Blue ", "", "Red"] }, { question: "Ok?", kind: "yes-no", choices: ["x"] }])).toEqual([
      { question: "Colour?", kind: "choice", choices: ["Blue", "Red"], multiple: false },
      { question: "Ok?", kind: "yes-no", choices: ["Yes", "No"], multiple: false },
    ]);
  });

  it("tells the agent what to fix", () => {
    expect(() => readChatQuestions("Colour?")).toThrow(/list of one or more/);
    expect(() => readChatQuestions([{ question: "", kind: "yes-no" }])).toThrow(/has no words/);
    expect(() => readChatQuestions([{ question: "Colour?", kind: "text" }])).toThrow(/"choice" or "yes-no"/);
    expect(() => readChatQuestions([{ question: "Colour?", kind: "choice", choices: Array.from({ length: 9 }, (_, i) => `c${i}`) }])).toThrow(/at most 8/);
  });

  it("checks the person's answers against the questions", () => {
    const questions = readChatQuestions([{ question: "Pages?", kind: "choice", choices: ["Home", "Shop"], multiple: true }]);
    expect(readChatAnswers(questions, [{ picked: ["Shop", "Home", "Shop"], own: " " }])).toEqual([{ picked: ["Shop", "Home"], own: null }]);
    expect(() => readChatAnswers(questions, [])).toThrow(/Answer every question/);
    expect(() => readChatAnswers(questions, [{ picked: ["Blog"] }])).toThrow(/not a choice/);
  });

  it("writes the answers as the person's message, and the questions for Discord and Slack", () => {
    const questions = readChatQuestions([
      { question: "Colour?", kind: "choice", choices: ["Blue", "Red"] },
      { question: "Ok?", kind: "yes-no" },
    ]);
    expect(answersMessage(questions, [{ picked: ["Red"], own: null }, { picked: [], own: "Only on Mondays" }])).toBe("Colour?\nRed\n\nOk?\nOnly on Mondays");
    expect(questionsInWords(questions, (words) => `*${words}*`)).toBe("*Question* Colour?\nBlue · Red\n\n*Question* Ok?\nYes or no\n\nAnswer here in words, or on the card in Catervas.");
  });
});
