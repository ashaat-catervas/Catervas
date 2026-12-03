import { describe, expect, it } from "vitest";
import type { Call, Identity, Limits, Usage } from "../../src/sockets.js";

/**
 * What every piece plugged into the three sockets must do, whichever host it
 * belongs to. A host's own pieces run these with what it needs to make them.
 */
export function describeIdentity(
  name: string,
  make: () => { identity: Identity; signedIn: Call; strangers: Call[] },
): void {
  describe(`${name}: who is making a call`, () => {
    it("knows the person behind a signed-in call, and the same person each time", async () => {
      const { identity, signedIn } = make();
      const first = await identity.who(signedIn);
      expect(first).not.toBeNull();
      expect(typeof first!.id).toBe("string");
      expect(await identity.who(signedIn)).toEqual(first);
    });

    it("knows no one behind a call that shows nothing, or the wrong thing", async () => {
      const { identity, strangers } = make();
      expect(await identity.who({ headers: {}, cookies: {} })).toBeNull();
      for (const call of strangers) expect(await identity.who(call)).toBeNull();
    });
  });
}

export function describeLimits(name: string, make: () => Limits): void {
  describe(`${name}: what a workspace may do`, () => {
    it("answers yes, or no with a sentence for the person", async () => {
      const limits = make();
      for (const action of [
        { kind: "agent.start", agentId: "ag_1", groupId: "grp_1" },
        { kind: "agent.start", agentId: "ag_2", groupId: null },
        { kind: "file.add", groupId: "grp_1", bytes: 1024 },
      ] as const) {
        const verdict = await limits.check(action);
        if (!verdict.allowed) expect(verdict.reason.trim().length).toBeGreaterThan(0);
        else expect(verdict).toEqual({ allowed: true });
      }
    });
  });
}

export function describeUsage(name: string, make: () => Usage): void {
  describe(`${name}: what happened that costs money`, () => {
    it("takes every kind of record at once, without failing", () => {
      const usage = make();
      const at = Date.now();
      expect(() => {
        usage.record({ kind: "agent.start", agentId: "ag_1", groupId: "grp_1", at });
        usage.record({ kind: "reply.end", agentId: "ag_1", groupId: null, at });
        usage.record({ kind: "file.add", groupId: "grp_1", bytes: 10, at });
      }).not.toThrow();
    });
  });
}
