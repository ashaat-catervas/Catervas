import { describe, expect, it } from "vitest";
import { GroupSpec, nextWorkspaceColour, workspaceColourOf, WORKSPACE_COLOURS } from "../src/index.js";

describe("workspace colours", () => {
  it("hands out the colour the fewest workspaces have, the first in order when several tie", () => {
    expect(nextWorkspaceColour([])).toBe("teal");
    expect(nextWorkspaceColour(["teal", "violet"])).toBe("moss");
    expect(nextWorkspaceColour(["violet"])).toBe("teal");
    expect(nextWorkspaceColour([...WORKSPACE_COLOURS, "teal", "violet"])).toBe("moss");
  });

  it("reads a workspace saved before colours existed as having none, and shows one chosen from its id", () => {
    const older = GroupSpec.parse({ id: "grp_older", ownerId: "local", name: "Older" });
    expect(older.colour).toBeNull();
    const shown = workspaceColourOf(older);
    expect(WORKSPACE_COLOURS).toContain(shown);
    expect(workspaceColourOf(older)).toBe(shown);
    expect(workspaceColourOf({ ...older, colour: "plum" })).toBe("plum");
  });

  it("never offers Catervas yellow", () => {
    expect(GroupSpec.safeParse({ id: "grp_y", ownerId: "local", name: "Yellow", colour: "yellow" }).success).toBe(false);
  });
});
