import { describe, expect, it } from "vitest";
import type { AccessCategoryView, AccessConnectorView, AccessLevel } from "@catervas/core";
import {
  accessSentence,
  countsWords,
  differentWords,
  loosenedBy,
  looseningQuestion,
  sharedLevel,
} from "../src/connectorAccess.js";

const category = (name: string, level: AccessLevel, more: Partial<AccessCategoryView> = {}): AccessCategoryView => ({
  name,
  kind: "other",
  starts: "ask",
  level,
  from: "start",
  workspaceLevel: null,
  agentsWithOwn: 0,
  tools: [],
  ...more,
});

const gmail = (...categories: AccessCategoryView[]): AccessConnectorView => ({
  connector: "gmail",
  title: "Gmail",
  inherited: false,
  movesHere: true,
  categories,
  newTools: 0,
});

describe("the words of the Access screen", () => {
  it("says what the agent may do, written from the levels", () => {
    const connector = gmail(category("Read mail", "allow"), category("Send mail", "ask"), category("Delete mail", "denied"));
    expect(accessSentence(connector)).toBe("Goes ahead by itself with Read mail. Asks before Send mail. Never allowed: Delete mail.");
    expect(countsWords(connector)).toBe("3 categories: 1 at Always allow, 1 at Ask, 1 Denied");
  });

  it("says that Ask runs without asking for an agent set to Allow everything, and Denied still refuses", () => {
    const connector = gmail(category("Read mail", "allow"), category("Send mail", "ask"), category("Delete mail", "denied"));
    expect(accessSentence(connector, true)).toBe("Goes ahead by itself with Read mail and Send mail. Never allowed: Delete mail.");
  });

  it("says when Catervas has seen no tools yet", () => {
    expect(accessSentence(gmail())).toMatch(/has not seen this connector's tools yet/);
    expect(countsWords(gmail())).toBe("No categories yet");
  });

  it("shows one level for the whole connector only when every category has it", () => {
    expect(sharedLevel(gmail(category("A", "ask"), category("B", "ask")))).toBe("ask");
    expect(sharedLevel(gmail(category("A", "ask"), category("B", "allow")))).toBeNull();
  });

  it("asks before making a connector looser, naming only what would change, and never before making it stricter", () => {
    const connector = gmail(category("Read mail", "allow"), category("Send mail", "ask"), category("Delete mail", "denied"));
    expect(loosenedBy(connector, "denied")).toEqual([]);
    expect(loosenedBy(connector, "allow").map((each) => each.name)).toEqual(["Send mail", "Delete mail"]);
    expect(looseningQuestion(connector, "allow", "Marketing-SEO")).toBe(
      "Set every category of Gmail to Always allow? Marketing-SEO will then use Send mail and Delete mail with no question.",
    );
  });

  it("marks an agent's own level that differs from the workspace's", () => {
    expect(differentWords(category("Send mail", "allow", { from: "agent", workspaceLevel: "ask" }))).toBe(
      "Different from the workspace, which says Ask.",
    );
    expect(differentWords(category("Send mail", "ask", { from: "workspace", workspaceLevel: "ask" }))).toBeNull();
  });
});
