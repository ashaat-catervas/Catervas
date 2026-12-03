import { describe, expect, it } from "vitest";
import { ECOSYSTEMS } from "../../daemon/src/ecosystems.js";
import { ECOSYSTEM_LOOKS } from "../src/ecosystemLogos.js";

describe("the ecosystem logos", () => {
  it("has a logo drawn for every ecosystem Catervas ships", () => {
    for (const ecosystem of ECOSYSTEMS) expect(Object.keys(ECOSYSTEM_LOOKS), ecosystem.id).toContain(ecosystem.id);
  });

  it("gives each ecosystem a colour of its own", () => {
    const colours = Object.values(ECOSYSTEM_LOOKS).map((look) => look.to);
    expect(new Set(colours).size).toBe(colours.length);
  });
});
