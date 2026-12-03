import { describe, expect, it } from "vitest";
import { blocksToMarkdown, keepUnchanged, markdownToBlocks, type PageBlock } from "../src/page-markdown.js";

// Inline formulas in pages, 22 November 2026: an agent writes LaTeX between single dollar signs, and the page shows
// it typeset. Until then "$E = mc^2$" was plain text, and a "_" or "\{" inside it was taken for Markdown.
const contentOf = (markdown: string) => markdownToBlocks(markdown)[0]!.content;
const formula = (latex: string) => ({ type: "formula", props: { latex } });

describe("inline formulas in a page's Markdown", () => {
  it("reads LaTeX between single dollar signs as a formula, and writes it back unchanged", () => {
    for (const markdown of ["Energy $E = mc^2$ here.", "$\\frac{a}{b}$ and $\\{1,2\\}$", "Index $a_1 * b_2$ stays one formula", "$a\\$b$ holds a dollar"]) {
      expect(blocksToMarkdown(markdownToBlocks(markdown))).toBe(markdown);
    }
    expect(contentOf("Energy $E = mc^2$ here.")).toEqual([
      { type: "text", text: "Energy ", styles: {} },
      formula("E = mc^2"),
      { type: "text", text: " here.", styles: {} },
    ]);
    // Markdown's own marks inside a formula belong to the formula.
    expect(contentOf("Index $a_1 * b_2$ stays one formula")[1]).toEqual(formula("a_1 * b_2"));
    expect(contentOf("$\\{1,2\\}$")[0]).toEqual(formula("\\{1,2\\}"));
  });

  it("leaves dollar signs that are not a formula as they are: prices, \\$, and dollars with spaces inside", () => {
    expect(contentOf("it costs $5 and $10")).toEqual([{ type: "text", text: "it costs $5 and $10", styles: {} }]);
    expect(contentOf("a $ x $ b")).toEqual([{ type: "text", text: "a $ x $ b", styles: {} }]);
    expect(contentOf("$x$5 is not one")).toEqual([{ type: "text", text: "$x$5 is not one", styles: {} }]);
    expect(contentOf("price \\$5, and $x$")).toEqual([{ type: "text", text: "price $5, and ", styles: {} }, formula("x")]);
    for (const markdown of ["it costs $5 and $10", "a $ x $ b", "$x$5 is not one"]) expect(blocksToMarkdown(markdownToBlocks(markdown))).toBe(markdown);
  });

  it("keeps dollar signs in code as they are", () => {
    expect(contentOf("`$x$` code")[0]).toEqual({ type: "text", text: "$x$", styles: { code: true } });
    const block = markdownToBlocks("```\nlet a = $x$;\n```")[0]!;
    expect(block.type).toBe("codeBlock");
    expect(block.content).toEqual([{ type: "text", text: "let a = $x$;", styles: {} }]);
  });

  it("writes plain words that look like a formula so that they stay plain words", () => {
    const typed: PageBlock[] = [{ type: "paragraph", content: [{ type: "text", text: "plain $x$ words", styles: {} }] }];
    const markdown = blocksToMarkdown(typed);
    expect(markdown).toBe("plain \\$x\\$ words");
    expect(markdownToBlocks(markdown)[0]!.content).toEqual([{ type: "text", text: "plain $x$ words", styles: {} }]);
  });

  it("keeps a formula a person wrote in the editor when an agent rewrites the page unchanged", () => {
    const before: PageBlock[] = [{ id: "kept", type: "paragraph", content: [{ type: "text", text: "Area ", styles: {} }, formula("\\pi r^2")] }];
    const after = markdownToBlocks(blocksToMarkdown(before));
    expect(keepUnchanged(before, after)[0]!.id).toBe("kept");
  });

  it("opens a page made before formulas unchanged", () => {
    const markdown = "# Notes\n\nA *plain* page with a [link](https://example.com) and $5.\n\n- one\n- two";
    expect(blocksToMarkdown(markdownToBlocks(markdown))).toBe(markdown);
  });
});
