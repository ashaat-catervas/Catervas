import { describe, expect, it } from "vitest";
import { repositoryCountWords, typedRepository } from "../src/WorkspaceGitHub";

describe("the GitHub button of a workspace", () => {
  it("counts the connected repositories, and says nothing while none were chosen", () => {
    expect(repositoryCountWords(null)).toBeNull();
    expect(repositoryCountWords([])).toBe("0 repositories");
    expect(repositoryCountWords(["acme/billing"])).toBe("1 repository");
    expect(repositoryCountWords(["acme/billing", "acme/docs"])).toBe("2 repositories");
  });
});

describe("a repository typed by hand", () => {
  it("is read as owner/name, from a name or a GitHub address", () => {
    expect(typedRepository("acme/billing")).toBe("acme/billing");
    expect(typedRepository("  https://github.com/acme/billing.git ")).toBe("acme/billing");
    expect(typedRepository("https://github.com/acme/billing/")).toBe("acme/billing");
    expect(typedRepository("billing")).toBeNull();
    expect(typedRepository("acme/billing/issues")).toBeNull();
  });
});
