import { describe, expect, it } from "vitest";
import { servicesToOffer } from "../src/connectors.js";

const catalog = [{ name: "notion" }, { name: "clickup" }, { name: "linear" }];

describe("the well-known services offered to an agent", () => {
  it("still offers a service another agent already has", () => {
    // Notion is on the shelf because the first agent was given it; the second agent has none.
    expect(servicesToOffer(catalog, { connectors: [] }).map((entry) => entry.name)).toEqual([
      "notion",
      "clickup",
      "linear",
    ]);
  });

  it("leaves out only what this agent already has as its own", () => {
    const offered = servicesToOffer(catalog, { connectors: [{ name: "notion" }] });
    expect(offered.map((entry) => entry.name)).toEqual(["clickup", "linear"]);
  });

  it("still offers one the agent has only from its workspace, so it can use its own account", () => {
    const offered = servicesToOffer(catalog, { connectors: [{ name: "notion", inherited: true }] });
    expect(offered.map((entry) => entry.name)).toContain("notion");
  });
});
