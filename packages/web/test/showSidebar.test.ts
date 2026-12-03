import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

describe("bringing a hidden sidebar back", () => {
  it("shows a button in the top bar while the sidebar is hidden on a wide screen", () => {
    // The owner hid the sidebar on 2026-11-25 and found nothing on screen that brought it back.
    const app = read("App.tsx");
    expect(app).toMatch(/onShowSidebar=\{railHidden \? \(\) => setRailHidden\(false\) : undefined\}/);
    const shell = read("Shell.tsx");
    expect(shell).toMatch(/\{onShowSidebar && \(\s*<Button[\s\S]*?aria-label="Show the sidebar"[\s\S]*?onClick=\{onShowSidebar\}/);
  });
});
