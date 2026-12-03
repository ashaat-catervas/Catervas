import { describe, expect, it } from "vitest";
import { suggestedWhere } from "../src/where";

// Owner's decision of 26 November 2026: people may still run agents on this computer, but Catervas recommends containers.
describe("where a new agent runs when nobody chose", () => {
  it("is a container wherever one can be used", () => {
    expect(suggestedWhere(true, null)).toBe("docker");
    expect(suggestedWhere(true, "docker")).toBe("docker");
  });

  it("is this computer when no container can be used, or the person chose this computer last time", () => {
    expect(suggestedWhere(false, null)).toBe("local");
    expect(suggestedWhere(false, "docker")).toBe("local");
    expect(suggestedWhere(true, "local")).toBe("local");
  });
});
