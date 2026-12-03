import { describe, expect, it } from "vitest";
import type { Secrets } from "../../src/vault.js";

/**
 * What every keeper of secrets must do, whichever host it belongs to. `make`
 * gives a new, empty keeper for each test; `reopen`, where given, gives the
 * same keeper afresh, as after a restart, and must still hold what was kept.
 */
export function describeSecrets(
  name: string,
  make: () => { secrets: Secrets; reopen?: () => Secrets },
): void {
  describe(`${name}: keeping secrets`, () => {
    it("gives back what was kept, and nothing for a name never kept", () => {
      const { secrets } = make();
      expect(secrets.has("agent/a/github")).toBe(false);
      expect(secrets.get("agent/a/github")).toBeUndefined();
      secrets.set("agent/a/github", "one");
      secrets.set("agent/a/github", "two");
      secrets.set("agent/b/github", "");
      expect(secrets.get("agent/a/github")).toBe("two");
      expect(secrets.has("agent/b/github")).toBe(true);
      expect(secrets.get("agent/b/github")).toBe("");
    });

    it("forgets only the names that start with the prefix", () => {
      const { secrets } = make();
      secrets.set("agent/a/github", "1");
      secrets.set("agent/a/slack", "2");
      secrets.set("agent/ab/github", "3");
      secrets.removePrefix("agent/a/");
      expect(secrets.has("agent/a/github")).toBe(false);
      expect(secrets.has("agent/a/slack")).toBe(false);
      expect(secrets.get("agent/ab/github")).toBe("3");
      // A prefix that names nothing is not a fault.
      secrets.removePrefix("agent/none/");
    });

    it("keeps what was set when it is opened afresh", (context) => {
      const made = make();
      if (!made.reopen) return context.skip();
      made.secrets.set("model/key", "sk-stand-in");
      made.secrets.set("agent/a/github", "x");
      made.secrets.removePrefix("agent/");
      const again = made.reopen();
      expect(again.get("model/key")).toBe("sk-stand-in");
      expect(again.has("agent/a/github")).toBe(false);
    });
  });
}
