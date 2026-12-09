import { noLimits, type Action, type Limits, type Usage, type UsageRecord, type Verdict } from "../../daemon/src/sockets.js";

/**
 * What the cloud host asks the limits socket about, beside what every host asks: before an agent's container is
 * woken, with how many of the workspace's containers are running. Cloudflare's containers, in the mode that gives
 * each agent a size of its own, have no upper limit on how many run at once, so the ceiling is kept here, in our
 * own code, as the stage 0 trials found. A piece plugged in that does not know this kind of question allows it.
 */
export type CloudAction = Action | { kind: "container.wake"; agentId: string; groupId: string; running: number };

/** May this workspace do this? The limits socket, with the cloud host's own question. */
export interface CloudLimits {
  check(action: CloudAction): Promise<Verdict>;
  /**
   * How long an agent of this workspace is idle before its container sleeps, in milliseconds, so that it can be
   * tuned without a release of the product. A piece that does not say leaves the plan's fifteen minutes (three until 9 December 2026).
   */
  idleTime?(groupId: string | null): Promise<number | undefined>;
}

/**
 * A ceiling on the containers of one workspace that run at once, in front of another limits piece. The number
 * is the deployment's to give; this package names none.
 */
export function containerCeiling(most: number, behind: Limits | CloudLimits = noLimits): CloudLimits {
  return {
    async check(action) {
      if (action.kind === "container.wake" && action.running >= most) {
        return { allowed: false, reason: `This workspace already has ${action.running} agents awake, which is as many as it may have at once. Stop one, or wait for one to go to sleep.`, full: "workspace" };
      }
      return (behind as CloudLimits).check(action);
    },
    idleTime: (groupId) => (behind as CloudLimits).idleTime?.(groupId) ?? Promise.resolve(undefined),
  };
}

/**
 * The cloud host's built-in Usage: each record is written as one line of the Worker's log, which Cloudflare
 * keeps with the Worker's other logs. A deployment that saves records for invoices plugs in a piece of its own.
 */
export class LoggedUsageLine implements Usage {
  record(record: UsageRecord): void {
    try {
      console.log(JSON.stringify({ usage: record }));
    } catch {
      // A record that cannot be written is lost; what happened goes on.
    }
  }
}
