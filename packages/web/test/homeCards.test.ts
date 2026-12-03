import { describe, expect, it } from "vitest";
import { hiddenCardsFrom, homeCardsFor } from "../src/HomeCards";

describe("the cards on a workspace's Home", () => {
  it("shows every card, in the owner's order, where everything is offered", () => {
    expect(homeCardsFor({ agents: true, jobs: true, shelf: true }, true)).toEqual(["waiting", "pages", "jobs", "agents", "recent", "access", "pinned"]);
  });

  it("leaves out what this Catervas does not offer", () => {
    expect(homeCardsFor({ agents: false, jobs: false, shelf: false }, true)).toEqual(["pages", "agents", "pinned"]);
    expect(homeCardsFor({ agents: true, jobs: true, shelf: true }, false)).not.toContain("pages");
    expect(homeCardsFor({ agents: true, jobs: true, shelf: true }, false)).not.toContain("pinned");
  });

  it("keeps only Waiting on you, Pages and files and Jobs coming up on Home at first", () => {
    expect(hiddenCardsFrom(null)).toEqual(["agents", "recent", "access", "pinned"]);
    expect(hiddenCardsFrom("not a list")).toEqual(["agents", "recent", "access", "pinned"]);
  });

  it("keeps what the person chose with Customise, and forgets cards that no longer exist", () => {
    expect(hiddenCardsFrom("[]")).toEqual([]);
    expect(hiddenCardsFrom('["jobs","gone"]')).toEqual(["jobs"]);
  });
});
