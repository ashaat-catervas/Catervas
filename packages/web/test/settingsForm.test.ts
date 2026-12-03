import { describe, expect, it } from "vitest";
import { parseSettings, preApproves, withSetting } from "../src/settingsForm.js";

const file = `{
  "hooks": { "Stop": [{ "hooks": [{ "type": "command", "command": "notify" }] }] },
  "effortLevel": "low",
  "permissions": { "deny": ["Bash(rm:*)"] }
}`;

describe("the settings form", () => {
  it("changes only the key it was asked to and keeps every other key", () => {
    const next = JSON.parse(withSetting(file, "effortLevel", "high"));
    expect(next.effortLevel).toBe("high");
    expect(next.hooks).toEqual({ Stop: [{ hooks: [{ type: "command", command: "notify" }] }] });
    expect(next.permissions).toEqual({ deny: ["Bash(rm:*)"] });
  });

  it("keeps the keys in their order and adds a new one at the end", () => {
    const next = withSetting(file, "fastMode", true);
    expect(Object.keys(JSON.parse(next))).toEqual(["hooks", "effortLevel", "permissions", "fastMode"]);
  });

  it("removes a key when it is cleared, so the harness's default applies", () => {
    expect(JSON.parse(withSetting(file, "effortLevel", undefined)).effortLevel).toBeUndefined();
  });

  it("starts a file that does not exist yet, and empties one whose last key is cleared", () => {
    expect(JSON.parse(withSetting("", "language", "spanish"))).toEqual({ language: "spanish" });
    expect(withSetting('{ "language": "spanish" }', "language", undefined)).toBe("");
  });

  it("writes environment variables as an object of names and text", () => {
    const next = JSON.parse(withSetting("", "env", { DEBUG: "1" }));
    expect(next.env).toEqual({ DEBUG: "1" });
  });

  it("refuses to change a file that is not valid JSON, instead of losing it", () => {
    expect(() => withSetting("{ broken", "fastMode", true)).toThrow();
    expect("mistake" in parseSettings("{ broken")).toBe(true);
    expect("mistake" in parseSettings("[1, 2]")).toBe(true);
  });

  it("notices settings that let the harness act without asking", () => {
    expect(preApproves({ permissions: { allow: ["Bash(ls:*)"] } })).toBe(true);
    expect(preApproves({ permissions: { defaultMode: "acceptEdits" } })).toBe(true);
    expect(preApproves({ permissions: { defaultMode: "default", deny: ["Bash"] } })).toBe(false);
    expect(preApproves({})).toBe(false);
  });
});
