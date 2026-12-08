import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "@catervas/daemon";
import { connectorsToOffer, howItConnects } from "../src/CloudAddConnector";
import { holdsFrom, skillsToOffer } from "../src/CloudSkills";

const web = (name: string, signIn: boolean): CatalogEntry =>
  ({ name, title: name[0]!.toUpperCase() + name.slice(1), url: `https://${name}.example/mcp`, category: "Search", description: `Use ${name}`, license: null, connector: { kind: "http", name, url: `https://${name}.example/mcp`, headers: {}, secrets: [], signIn } }) as CatalogEntry;
const program = (name: string, secrets: string[]): CatalogEntry =>
  ({ name, title: name, url: "", category: "Databases", description: `Run ${name}`, license: "MIT", connector: { kind: "stdio", name, command: "npx", args: ["-y", name], env: {}, secrets } }) as CatalogEntry;

// Until 2026-11-22 the cloud dashboard said that adding one connector or one skill "comes in a later version".
describe("adding one connector or skill to an agent in the cloud", () => {
  const library = [web("notion", true), web("exa", false), program("memory", []), program("brave-search", ["BRAVE_API_KEY"])];

  it("offers what the agent does not have, narrowed by what the person typed", () => {
    expect(connectorsToOffer(library, ["notion"], "").map((each) => each.name)).toEqual(["exa", "memory", "brave-search"]);
    expect(connectorsToOffer(library, [], "DATABASES").map((each) => each.name)).toEqual(["memory", "brave-search"]);
    expect(connectorsToOffer(library, [], "nothing like it")).toEqual([]);
  });

  it("says how each connector is used before it is added, except the usual sign-in from the browser", () => {
    // Most connectors are signed in to from the browser after adding, which the line after adding says, so their
    // cards say nothing (owner, 7 December 2026: fewer words).
    expect(howItConnects(library[0]!, undefined)).toBeNull();
    expect(howItConnects(library[1]!, undefined)).toBe("It needs no key and no sign-in.");
    expect(howItConnects(library[2]!, undefined)).toMatch(/runs inside the agent's computer/);
    // A key kept where the agent could read it is said before the person pastes it.
    expect(howItConnects(library[3]!, undefined)).toMatch(/where the agent could read it/);
    expect(howItConnects(library[2]!, "It needs a web browser.")).toBe("It needs a web browser.");
  });

  it("offers the skills the agent does not have", () => {
    const skills = [
      { name: "research", title: "Research", description: "Look into a question" },
      { name: "code-review", title: "Code review", description: "Read a change for faults" },
    ];
    expect(skillsToOffer(skills, ["research"], "").map((each) => each.name)).toEqual(["code-review"]);
    expect(skillsToOffer(skills, [], "question").map((each) => each.name)).toEqual(["research"]);
  });

  it("says when the change holds", () => {
    expect(holdsFrom("Rae", true)).toBe("Rae is awake, so it uses this from its next waking.");
    expect(holdsFrom("Rae", false)).toBe("Rae uses this the next time it wakes.");
  });
});
