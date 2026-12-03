import { describe, expect, it } from "vitest";
import { WorkspaceItems } from "../../src/items.js";
import type { TestHost } from "./host.js";
import { places } from "./places.js";
import { group } from "./store.js";

/** What the pages must do over any host's database. */
export function describePages(host: TestHost): void {
  describe(`${host.name}: the pages`, () => {
    const opened = places(host);
    const setUp = () => {
      const { store, reopen } = opened.open();
      store.saveGroup(group());
      return { reopen, items: new WorkspaceItems(store) };
    };

    it("keeps a page, its versions and the pages inside it when opened again", () => {
      const { reopen, items } = setUp();
      const plan = items.createPage("grp_host", "Plan", "ada", "# Plan\n\nFirst words.");
      items.writePage("grp_host", plan.id, "# Plan\n\nBetter words.", "bo");
      const inner = items.createPage("grp_host", "Details", "ada", "Inside the plan.", plan.id);

      const again = new WorkspaceItems(reopen());
      const read = again.readPage("grp_host", "Plan");
      expect(read.markdown).toContain("Better words.");
      expect(read.version).toBe(2);
      expect(again.versions(plan.id, "grp_host").map((version) => version.number)).toEqual([2, 1]);
      expect(again.readPage("grp_host", plan.id, 1).markdown).toContain("First words.");
      expect(again.readPage("grp_host", "Plan/Details").item.id).toBe(inner.id);
    });

    it("refuses a write made against a page someone changed since it was read", () => {
      const { items } = setUp();
      const page = items.createPage("grp_host", "Notes", "ada", "one");
      const { revision } = items.readPage("grp_host", page.id);
      items.writePage("grp_host", page.id, "two", "bo", revision);
      expect(() => items.writePage("grp_host", page.id, "three", "ada", revision)).toThrow();
      expect(items.readPage("grp_host", page.id).markdown).toContain("two");
    });
  });
}
