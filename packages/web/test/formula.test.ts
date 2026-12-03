import { describe, expect, it } from "vitest";
import katex from "katex";
import { FORMULA } from "../../daemon/src/page-markdown";
import { cleanLatex, FORMULA_SOURCE, typedFormula, typeset } from "../src/formula";

// Inline formulas in pages, 22 November 2026.
describe("formulas in the page editor", () => {
  it("uses the same rule for dollar signs as the daemon reading an agent's Markdown", () => {
    expect(FORMULA_SOURCE).toBe(FORMULA.source);
  });

  it("turns a formula just typed, followed by a space, into a formula, and nothing else", () => {
    expect(typedFormula("Energy $E = mc^2$ ")).toEqual({ latex: "E = mc^2", length: "$E = mc^2$ ".length });
    expect(typedFormula("it costs $5 and $10 ")).toBeNull();
    expect(typedFormula("a $ x $ ")).toBeNull();
    expect(typedFormula("price \\$5$ ")).toBeNull();
    expect(typedFormula("$x$")).toBeNull();
  });

  it("typesets a formula, and says in plain words why one cannot be read, without throwing", () => {
    const good = typeset(katex, "\\frac{a}{b}");
    expect("html" in good && good.html).toContain("katex");
    const broken = typeset(katex, "\\frac{a");
    expect(broken).toEqual({ problem: expect.stringMatching(/^This formula could not be read: /) });
    expect(typeset(katex, " ")).toEqual({ problem: "This formula is empty." });
  });

  it("trusts nothing in a formula: no links, no styles that load anything", () => {
    const shown = typeset(katex, "\\href{javascript:alert(1)}{x} \\includegraphics{https://example.com/a.png}");
    const html = "html" in shown ? shown.html : "";
    // The commands are shown as unknown, in red, and their words stay only as the formula's written source.
    expect(html).not.toMatch(/<a\b|<img\b|href=|src=/);
    expect(html).toContain("\\href");
  });

  it("keeps a formula's LaTeX on one line, with a dollar sign inside written as \\$", () => {
    expect(cleanLatex("  a +\n b  ")).toBe("a + b");
    expect(cleanLatex("a$b")).toBe("a\\$b");
    expect(cleanLatex("a\\$b")).toBe("a\\$b");
  });
});
