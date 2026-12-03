import { describe, expect, it } from "vitest";
import type { HarnessOption } from "@catervas/core";
import { withDeploymentEffort } from "../src/deployment-choices.js";

const effort: HarnessOption = {
  id: "effort",
  name: "Effort",
  description: null,
  category: "thought_level",
  value: "default",
  choices: ["default", "low", "medium", "high"].map((value) => ({ value, name: value, description: null })),
};
const model: HarnessOption = { id: "model", name: "Model", description: null, category: "model", value: "haiku", choices: [{ value: "haiku", name: "Haiku", description: null }] };

// Staging, 22 November: a new agent showed effort "Default" although the deployment started it at low effort.
describe("the effort a cloud agent shows", () => {
  it("is the deployment's own where the person chose none", () => {
    expect(withDeploymentEffort([model, effort], {}, "low").map((each) => each.value)).toEqual(["haiku", "low"]);
  });

  it("is the person's own choice where there is one, and as reported where the deployment sets none", () => {
    expect(withDeploymentEffort([effort], { effort: "high" }, "low")[0]!.value).toBe("default");
    expect(withDeploymentEffort([effort], {}, undefined)[0]!.value).toBe("default");
    // An effort the program does not offer is not shown as in force.
    expect(withDeploymentEffort([effort], {}, "max")[0]!.value).toBe("default");
  });
});
