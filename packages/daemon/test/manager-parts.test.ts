import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const read = (file: string) => fs.readFileSync(path.join(src, file), "utf8");

/** The files a file imports code from, leaving out imports of types alone. */
function codeImports(text: string): string[] {
  return [...text.matchAll(/^import (?!type )[^;]*?from "([^"]+)";/gms)].map((match) => match[1]!);
}

describe("the three parts of the manager", () => {
  it("keeps the workspace part from reaching an agent other than through what it is given", () => {
    const text = read("manager-workspaces.ts");
    expect(codeImports(text)).not.toContain("./manager.js");
    expect(codeImports(text)).not.toContain("./runner-client.js");
    expect(codeImports(text)).not.toContain("@catervas/runtimes");
    expect(text).not.toMatch(/\bRunnerClient\b|\bRuntimeDriver\b/);
  });

  it("keeps the views from changing anything", () => {
    const text = read("manager-views.ts");
    expect(codeImports(text)).not.toContain("./manager.js");
    const writes = [...text.matchAll(/this\.store\.(\w+)\(/g)].map((match) => match[1]!).filter((name) => /^(insert|save|set|delete|update|move|remove|add|bump|clear|trim)/.test(name));
    expect(writes).toEqual([]);
    expect(text).not.toMatch(/this\.host\.emit\(|\.emit\(/);
  });
});
