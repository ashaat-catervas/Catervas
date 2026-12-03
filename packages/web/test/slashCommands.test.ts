import { describe, expect, it } from "vitest";
import type { SlashCommand } from "@catervas/core";
import { commandQuery, commandText, isComplete, matchCommands } from "../src/slashCommands.js";

const command = (name: string, description = "", hint: string | null = null): SlashCommand => ({
  name,
  description,
  hint,
});

const commands = [
  command("compact", "Free up context by summarizing the conversation"),
  command("model", "Set the AI model", "<model>"),
  command("context", "Show current context usage"),
  command("$review-agent", "Perform a read-only review"),
];

describe("the slash command menu", () => {
  it("opens only while a slash and the start of a name are all that is typed", () => {
    expect(commandQuery("/")).toBe("");
    expect(commandQuery("/com")).toBe("com");
    expect(commandQuery("/compact ")).toBeNull();
    expect(commandQuery("hello /com")).toBeNull();
    expect(commandQuery("")).toBeNull();
  });

  it("shows every command for a bare slash, in the harness's order", () => {
    expect(matchCommands(commands, "").map((each) => each.name)).toEqual([
      "compact",
      "model",
      "context",
      "$review-agent",
    ]);
  });

  it("puts names that begin with what was typed before names that only contain it", () => {
    expect(matchCommands(commands, "co").map((each) => each.name)).toEqual(["compact", "context"]);
    expect(matchCommands(commands, "text").map((each) => each.name)).toEqual(["context", "compact"]);
  });

  it("finds a Codex skill by its name without the dollar sign", () => {
    expect(matchCommands(commands, "rev").map((each) => each.name)).toEqual(["$review-agent"]);
  });

  it("writes a Codex skill without the slash, and every other command with it", () => {
    expect(commandText(commands[0]!)).toBe("/compact");
    expect(commandText(commands[3]!)).toBe("$review-agent");
  });

  it("sends a whole command that takes nothing after it, instead of picking it again", () => {
    expect(isComplete("/compact", commands[0])).toBe(true);
    expect(isComplete("/comp", commands[0])).toBe(false);
    // A command that takes something after it is picked, so there is room to type it.
    expect(isComplete("/model", commands[1])).toBe(false);
  });
});
