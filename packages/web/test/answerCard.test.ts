import { describe, expect, it } from "vitest";
import { linkedPages, whoHears } from "../src/AnswerCard";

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
