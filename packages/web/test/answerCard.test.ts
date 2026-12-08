import { describe, expect, it } from "vitest";
import { bothWords, boxHint, boxLabel, linkedPages, whoHears } from "../src/AnswerCard";

describe("pages named in a question's details", () => {
  it("shows each name in bold, and lists each page once by its own name", () => {
    expect(linkedPages("See [[Launch plan]] and [[Plan/Pricing draft]], then [[Launch plan]] again.")).toEqual({
      text: "See **Launch plan** and **Pricing draft**, then **Launch plan** again.",
      names: ["Launch plan", "Pricing draft"],
    });
    expect(linkedPages("No links here.")).toEqual({ text: "No links here.", names: [] });
  });
});

describe("who hears the answer when the agent that asked has left", () => {
  const asked = { kind: "yes-no", choices: ["Yes", "No"], multiple: false, button: null, askedBy: { id: "a1", name: "Ada" }, answer: null } as const;
  it("says nothing while the agent that asked is there, and names who hears it otherwise", () => {
    expect(whoHears({ ask: asked, createdBy: "Ada", answerGoesTo: { id: "a1", name: "Ada", because: "asked" } })).toBeNull();
    expect(whoHears({ ask: null, createdBy: "Ada", answerGoesTo: { id: "a1", name: "Ada", because: "made" } })).toBeNull();
    expect(whoHears({ ask: asked, createdBy: "Ada", answerGoesTo: { id: "c1", name: "Cy", because: "agent" } })).toBe(
      "Ada is no longer in this workspace, so your answer goes to Cy.",
    );
    expect(whoHears({ ask: null, createdBy: "Ada", answerGoesTo: { id: "b1", name: "Bo", because: "agent" } })).toBe(
      "Ada is no longer in this workspace, so your answer goes to Bo.",
    );
    expect(whoHears({ ask: null, createdBy: "Ada", answerGoesTo: null })).toContain("nobody is told");
    expect(whoHears({ ask: null, createdBy: null, answerGoesTo: null })).toBeNull();
  });
});

describe("the box for the person's own words (owner, 7 December 2026)", () => {
  it("is offered on every kind of card, and says what it does on each", () => {
    expect(boxLabel("choice")).toBe("Or write your own answer");
    expect(boxLabel("yes-no")).toBe("Or write your own answer");
    expect(boxLabel("action")).toBe("Or write a reply");
    expect(boxLabel("text")).toBe("Your answer");
    expect(boxLabel("none")).toBe("Reply");
    expect(boxHint("yes-no")).toBe("Write your answer in your own words.");
    expect(boxHint("text")).toBeUndefined();
  });

  it("says what each way to send does with the words once some are written", () => {
    expect(bothWords({ kind: "yes-no", multiple: false, button: null })).toContain("sends only your words");
    expect(bothWords({ kind: "choice", multiple: true, button: null })).toContain("or alone as your answer");
    expect(bothWords({ kind: "action", multiple: false, button: "I made the app" })).toBe(
      "“Send reply” sends only your words, and the card stays open. “I made the app” sends your words with it as a note.",
    );
    expect(bothWords({ kind: "text", multiple: false, button: null })).toBeNull();
  });
});
