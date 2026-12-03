import { describe, expect, it } from "vitest";
import { afterSuccess, nameOf, raised } from "../src/problems.js";

describe("the notice for something that failed", () => {
  it("stays when a different action works", () => {
    // Stop failed, and the list of conversations was read again straight afterwards.
    const problem = raised("The agent could not be stopped.", "stop");
    expect(afterSuccess(problem, "load conversations")).toBe(problem);
  });

  it("goes when the action that raised it is tried again and works", () => {
    expect(afterSuccess(raised("That name is taken.", "rename"), "rename")).toBeNull();
  });

  it("is replaced by a newer failure, whose own success then clears it", () => {
    const newer = raised("Catervas is not answering.", "send");
    expect(afterSuccess(newer, "stop")).toBe(newer);
    expect(afterSuccess(newer, "send")).toBeNull();
  });

  it("has nothing to clear when there is no notice", () => {
    expect(afterSuccess(null, "stop")).toBeNull();
  });
});

describe("naming an action that was given no name", () => {
  it("gives the same name each time the same request is made, and another for another request", () => {
    const stop = (id: string) => () => `POST /api/agents/${id}/stop`;
    const read = (id: string) => () => `GET /api/agents/${id}/sessions`;
    expect(nameOf(stop("a"))).toBe(nameOf(stop("b")));
    expect(nameOf(stop("a"))).not.toBe(nameOf(read("a")));
  });
});
