import { describe, expect, it } from "vitest";
import type { AiReport } from "../src/visibility-ai.js";
import { aiFixes, fixId, googleFixes, machineSearch, mergeFixes, NEAR_FIXES_PER_SITE, pathOf, type KeptFix } from "../src/visibility-fixes.js";
import { checkDraft } from "../src/visibility-drafts.js";

/* Visibility's fixes are worked out from numbers already kept, so these tests need no stand-in service. */

const SITE = "sc-domain:harbourbakery.com";
const row = (key: string, position: number, impressions: number) => ({ key, position, impressions, clicks: 1, ctr: 1 / impressions, clicksBefore: 0 });

describe("fixes from Google's numbers", () => {
  it("puts the most shown search first, and keeps at most ten for a site", () => {
    const rows = Array.from({ length: 14 }, (_, at) => row(`search ${at}`, 12, 100 + at));
    const fixes = googleFixes(SITE, [...rows].sort((a, b) => b.impressions - a.impressions), []);
    expect(fixes).toHaveLength(NEAR_FIXES_PER_SITE);
    expect(fixes[0]!.subject).toBe("search 13");
    expect(fixes[0]!.score).toBeGreaterThan(fixes[1]!.score);
  });

  it("makes no fix of a search that a program sent, and keeps a search shown only a few times", () => {
    const fixes = googleFixes(SITE, [
      row("sourdough near me", 11, 40),
      row(`"harbourbakery.com" -site:harbourbakery.com -site:facebook.com -site:x.com`, 10, 30),
      row("inurl:bakery harbour", 12, 25),
      row("https://www.harbourbakery.com/menu", 9, 20),
      row("rye bread login", 9.8, 5),
      row("rye bread", 14, 1),
    ], []);
    expect(fixes.map((fix) => fix.subject)).toEqual(["sourdough near me", "rye bread login", "rye bread"]);
  });

  it("tells a search with operators or a web address from words that a person typed", () => {
    for (const query of ["-site:x.com bread", "bread site:x.com", "intitle:bread", "FILETYPE:pdf menu", "www.harbourbakery.com", "http://x.com/a"]) expect(machineSearch(query)).toBe(true);
    for (const query of ["harbourbakery.com", "bread website", "site plan bakery", "what is link building", "bread -rye", "info: bakery prices", "before: and after: cakes"]) expect(machineSearch(query)).toBe(false);
  });

  it("ranks a page that failed URL Inspection above one left out on purpose", () => {
    const at = { lastCrawl: null, link: null, checkedAt: 1 };
    const fixes = googleFixes(SITE, [], [
      { page: "https://harbourbakery.com/old", verdict: "NEUTRAL", coverage: "Excluded by 'noindex' tag", ...at },
      { page: "https://harbourbakery.com/menu?x=1", verdict: "FAIL", coverage: "Crawled - currently not indexed", ...at },
    ]);
    expect(fixes[1]!.score).toBeGreaterThan(fixes[0]!.score);
    expect(fixes[1]!.title).toBe("Get /menu?x=1 into Google's results");
  });

  it("asks to repair or redirect a page that answers not found, with the same id as before", () => {
    const at = { lastCrawl: null, link: null, checkedAt: 1 };
    const [fix] = googleFixes(SITE, [], [{ page: "https://harbourbakery.com/tools/old", verdict: "NEUTRAL", coverage: "Not found (404)", ...at }]);
    expect(fix!.title).toBe(`Repair or redirect /tools/old, which answers "not found"`);
    expect(fix!.why).toContain("redirect its address to the closest page that exists");
    expect(fix!.id).toBe(fixId("indexing", SITE, "https://harbourbakery.com/tools/old"));
  });
});

describe("fixes from AI answers", () => {
  const answer = (model: string, named: string[], competitors: string[], citations: string[] = []) => ({
    model,
    askedAt: 1,
    text: "",
    citations: citations.map((url) => ({ url, title: "" })),
    named,
    competitors,
    linked: false,
    recommends: null,
    cost: 0,
  });
  const report = (questions: AiReport["questions"]): AiReport => ({ weeks: ["2026-11-30"], week: "2026-11-30", rate: 0, rateBefore: null, answers: 1, competitors: [], questions });
  const question = (text: string, kind: string, answers: ReturnType<typeof answer>[]) => ({ id: text, text, kind, answers, history: [] });
  const onSite = (url: string) => new URL(url).hostname.endsWith("harbourbakery.com");

  it("ranks a question asked before buying above a general one, and leaves out a question with no answers", () => {
    const fixes = aiFixes(
      report([question("What is sourdough?", "learning", [answer("a", [], [])]), question("Where to buy bread?", "buying", [answer("a", [], [])]), question("Empty?", "buying", [])]),
      onSite,
    );
    expect(fixes.map((fix) => fix.subject)).toEqual(["What is sourdough?", "Where to buy bread?"]);
    expect(fixes[1]!.score).toBeGreaterThan(fixes[0]!.score);
    expect(fixes[0]!.why).toBe("None of the 1 AI answer named your product.");
  });

  it("joins the questions that cite one page, and counts no page of another site or of an answer that names the brand", () => {
    const fixes = aiFixes(
      report([
        question("One?", "buying", [answer("a", [], [], ["https://harbourbakery.com/menu#top", "https://elsewhere.com/list"]), answer("b", ["Harbour"], [], ["https://harbourbakery.com/about"])]),
        question("Two?", "comparing", [answer("a", [], [], ["https://harbourbakery.com/menu"])]),
      ]),
      onSite,
    ).filter((fix) => fix.kind === "cited-unnamed");
    expect(fixes).toHaveLength(1);
    expect(fixes[0]!.evidence).toEqual({ page: "https://harbourbakery.com/menu", questions: ["One?", "Two?"], models: ["a"] });
  });
});

describe("joining the fixes with people's choices", () => {
  const found = googleFixes(SITE, [row("a", 9, 50), row("b", 15, 10)], []);
  const kept = (id: string, state: KeptFix["state"], changedAt: number): KeptFix => ({ ...found[0]!, id, state, changedAt, changedBy: "Ana" });

  it("keeps a choice whose evidence is gone, marked old, and puts finished fixes after open ones", () => {
    const fixes = mergeFixes(found, [kept(found[0]!.id, "shipped", 5), kept("fix_gone", "rejected", 9)]);
    expect(fixes.map((fix) => [fix.subject, fix.state, fix.old])).toEqual([
      ["b", "new", false],
      ["a", "shipped", false],
      ["a", "rejected", true],
    ]);
  });

  it("gives the same id for the same subject in any case or spacing, and another for another site", () => {
    expect(fixId("near-first-page", SITE, " Sourdough ")).toBe(fixId("near-first-page", SITE, "sourdough"));
    expect(fixId("near-first-page", SITE, "sourdough")).not.toBe(fixId("near-first-page", "https://other.com/", "sourdough"));
    expect(pathOf("https://harbourbakery.com")).toBe("/");
  });
});

describe("the checks a program can do on a draft", () => {
  const kinds = "rye spelt barley oat wheat corn millet sorghum teff quinoa buckwheat emmer einkorn kamut durum rice chestnut almond hazel walnut".split(" ");
  const long = kinds.map((kind) => `Our ${kind} loaf is baked before dawn and sold warm at the counter each morning.`).join(" ").repeat(2);
  it("checks the title, the description and the address of a blog post only", () => {
    const blog = checkDraft({ kind: "blog", title: "x".repeat(61), description: "", slug: "" }, long, []);
    expect(blog.problems).toEqual(["The title has 61 characters. Google shows about 60 in its results.", "The description for search results is empty.", "The post has no address."]);
    expect(checkDraft({ kind: "change", title: "x".repeat(61), description: "", slug: "" }, "Change the title of /menu.", []).problems).toEqual([]);
  });

  it("finds a near copy of another page, and lists the sentences with numbers, quotations and claims", () => {
    const checks = checkDraft({ kind: "blog", title: "Bread", description: "d".repeat(80), slug: "bread" }, `${long}\n\nWe sold 2,000 loaves. "Best in town," says a review. The crust is dark.`, [{ name: "About us", markdown: long }]);
    expect(checks.problems).toEqual([expect.stringMatching(/^9\d% of the draft is the same as the page "About us"\.$/)]);
    expect(checks.facts).toEqual(["We sold 2,000 loaves.", '"Best in town," says a review.']);
  });
});
