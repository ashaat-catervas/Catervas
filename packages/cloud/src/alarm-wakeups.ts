import type { Store } from "../../daemon/src/store.js";
import type { Wakeups, WakeupsFor } from "../../daemon/src/wakeups.js";

/**
 * The wake-ups of one object, served by its one alarm. The notices and the job scheduler each ask
 * to be woken under a scope of their own, as on Node; the times are kept in the store's `wakeups` table, and
 * the object's alarm is set for the soonest of every scope. When the alarm goes off, `ring` makes every
 * wake-up that is due go off, soonest first, each once, and sets the alarm again for what is left.
 *
 * Cloudflare keeps the alarm with the object's storage, so an alarm set before the object was put away still
 * wakes it. What is kept in the table is the record: when the object is woken by anything, the alarm is set
 * again from it.
 */
export class AlarmWakeups {
  private readonly scopes = new Map<string, { onWake: (key: string) => void; now: () => number; started: boolean }>();

  constructor(
    /** The store the wake-ups are kept in, as it is now: an object may open it afresh. */
    readonly store: () => Store,
    private readonly alarm: { set(at: number): void; clear(): void },
  ) {}

  /** What the notices and the scheduler are given to make their wake-ups. */
  readonly wakeupsFor: WakeupsFor = (scope, onWake, now) => {
    this.scopes.set(scope, { onWake, now, started: false });
    return new ScopeWakeups(this, scope);
  };

  /** @internal */
  started(scope: string, started: boolean): void {
    const entry = this.scopes.get(scope);
    if (entry) entry.started = started;
    this.arm();
  }

  /** Set the alarm for the soonest wake-up of every scope that has started, or clear it when there is none. */
  arm(): void {
    let soonest: number | null = null;
    for (const [scope, entry] of this.scopes) {
      if (!entry.started) continue;
      const first = this.store().wakeups(scope)[0];
      if (first && (soonest === null || first.at < soonest)) soonest = first.at;
    }
    if (soonest === null) this.alarm.clear();
    else this.alarm.set(soonest);
  }

  /** The alarm went off: everything due goes off, each once, soonest first, and the alarm is set again. */
  ring(): void {
    const due: { scope: string; key: string; at: number }[] = [];
    for (const [scope, entry] of this.scopes) {
      if (!entry.started) continue;
      const until = entry.now();
      for (const row of this.store().wakeups(scope)) if (row.at <= until) due.push({ scope, key: row.key, at: row.at });
    }
    due.sort((a, b) => a.at - b.at);
    for (const { scope, key } of due) {
      const entry = this.scopes.get(scope);
      if (!entry?.started) continue;
      // Forgotten before it goes off, so that whatever it does may ask to be woken under the same key again.
      this.store().clearWakeup(scope, key);
      try {
        entry.onWake(key);
      } catch (error) {
        console.error(`A wake-up of "${scope}" met an error: ${(error as Error).stack ?? error}`);
      }
    }
    this.arm();
  }
}

class ScopeWakeups implements Wakeups {
  constructor(
    private readonly all: AlarmWakeups,
    private readonly scope: string,
  ) {}

  private get store(): Store {
    return this.all.store();
  }

  set(key: string, at: number): void {
    this.store.setWakeup(this.scope, key, at);
    this.all.arm();
  }

  clear(key: string): void {
    this.store.clearWakeup(this.scope, key);
    this.all.arm();
  }

  has(key: string): boolean {
    return this.store.wakeups(this.scope).some((row) => row.key === key);
  }

  keys(): string[] {
    return this.store.wakeups(this.scope).map((row) => row.key);
  }

  start(): void {
    this.all.started(this.scope, true);
  }

  close(): void {
    this.all.started(this.scope, false);
  }
}
