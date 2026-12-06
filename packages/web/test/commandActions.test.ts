import { describe, expect, it } from "vitest";
import { commandRank, commandWorkspace, newThingTitle, pagesFoundInside } from "../src/commandActions";

describe("the command bar's actions", () => {
  const groups = [{ id: "grp_a" }, { id: "grp_b" }];
  it("acts in the workspace open on screen, the workspace of the open page, or the only one there is", () => {
    expect(commandWorkspace({ page: "groups", selectedGroupId: "grp_b", selectedItem: null, groups })).toBe("grp_b");
    expect(commandWorkspace({ page: "item", selectedGroupId: null, selectedItem: { groupId: "grp_a" }, groups })).toBe("grp_a");
    expect(commandWorkspace({ page: "home", selectedGroupId: "grp_a", selectedItem: null, groups })).toBeNull();
    expect(commandWorkspace({ page: "home", selectedGroupId: null, selectedItem: null, groups: [{ id: "grp_only" }] })).toBe("grp_only");
  });

  it("names a new card or page from what was typed, without the words that ask for one", () => {
    expect(newThingTitle("  Fix   the login page ")).toBe("Fix the login page");
    expect(newThingTitle("new card: Call the printer")).toBe("Call the printer");
    expect(newThingTitle("make page Launch notes")).toBe("Launch notes");
    expect(newThingTitle("a")).toBeNull();
  });

  it("lists pages found by a line of their text, but not those already listed by their name", () => {
    const hits = [
      { id: "page_a", name: "Billing", line: { section: "Refunds", text: "A refund is paid within 14 days." } },
      { id: "page_b", name: "Refund rules", line: { section: null, text: "Refunds take a week." } },
      { id: "page_c", name: "Refunds", line: null },
    ];
    expect(pagesFoundInside(hits, (id) => id === "page_b")).toEqual([{ id: "page_a", name: "Billing", line: "A refund is paid within 14 days." }]);
  });

  it("puts a page found by a line of its text before the actions that make something new", () => {
    const foundInside = commandRank({ label: "Billing" }, "reminder");
    const newCard = commandRank({ label: "New card: reminder", makesNew: true }, "reminder");
    expect(foundInside).toBeLessThan(newCard);
    expect(commandRank({ label: "Reminder rules" }, "reminder")).toBeLessThan(foundInside);
  });
});
