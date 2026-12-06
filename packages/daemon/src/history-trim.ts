import type { Store } from "./store.js";

/**
 * Old tool output is shortened (owner, 6 December 2026). Tool output, such as the files an agent read and what its
 * commands printed, took 277 MB of the owner's 359 MB of history, and messages only 7 MB. Once nobody has used a
 * conversation for 30 days, Catervas keeps the start and the end of each long text in its tool calls, and says how
 * much it took out. Messages stay whole. A conversation used again is looked at again 30 days after that use.
 */

/** How long a conversation keeps its tool output whole after its last use: 30 days, as the owner chose. */
export const KEEP_WHOLE_MS = 30 * 24 * 60 * 60 * 1000;
/** How many characters of a long text stay at its start, and as many at its end. */
export const KEEP_CHARS = 2000;
/** A text shorter than this is left whole: shortening it would save almost nothing. */
const LONG_TEXT = KEEP_CHARS * 2 + 500;
/** How often Catervas looks for conversations to shorten. */
const EVERY_MS = 24 * 60 * 60 * 1000;
/** How long after Catervas starts it first looks, so that the start itself stays quick. */
const FIRST_AFTER_MS = 5 * 60 * 1000;
/** How many conversations are shortened at once, before Catervas answers anything else that waits. */
const BATCH = 20;

/** A long text, shortened to its start and its end with a line saying how much was taken out. Shorter texts stay as they are. */
export function shortenText(text: string): string {
  if (text.length <= LONG_TEXT) return text;
  const removed = text.length - KEEP_CHARS * 2;
  return `${text.slice(0, KEEP_CHARS)}\n\n[… ${removed.toLocaleString("en-US")} characters taken out, because this conversation was not used for 30 days …]\n\n${text.slice(-KEEP_CHARS)}`;
}

/**
 * A tool call's input or output with each long text in it shortened. Its shape stays the same, so that the chat can
 * still read a file's name or a command from it.
 */
export function shortenValue(value: unknown): unknown {
  if (typeof value === "string") return shortenText(value);
  if (Array.isArray(value)) return value.map(shortenValue);
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, shortenValue(each)]));
  return value;
}

/** Looks once a day for conversations unused for 30 days, and shortens their tool output, a few at a time. */
export class HistoryTrim {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(
    private readonly store: Pick<Store, "trimToolOutput">,
    private readonly now: () => number = Date.now,
  ) {}

  start(firstAfterMs = FIRST_AFTER_MS, everyMs = EVERY_MS): void {
    if (this.timer || this.closed) return;
    const next = (ms: number) => {
      this.timer = setTimeout(() => {
        void this.runOnce().finally(() => {
          if (!this.closed) next(everyMs);
        });
      }, ms);
      this.timer.unref?.();
    };
    next(firstAfterMs);
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Shorten every conversation that is due, a batch at a time, letting other work through between batches. */
  async runOnce(now = this.now()): Promise<{ sessions: number; events: number; savedChars: number }> {
    const total = { sessions: 0, events: 0, savedChars: 0 };
    while (!this.closed) {
      let done: { sessions: number; events: number; savedChars: number };
      try {
        done = this.store.trimToolOutput(now - KEEP_WHOLE_MS, BATCH);
      } catch (error) {
        console.error(`Catervas could not shorten old tool output: ${(error as Error).message}`);
        break;
      }
      total.sessions += done.sessions;
      total.events += done.events;
      total.savedChars += done.savedChars;
      if (done.sessions < BATCH) break;
      await new Promise((resolve) => setImmediate(resolve));
    }
    if (total.events > 0) {
      console.log(`Catervas shortened the tool output of ${total.sessions} conversations unused for 30 days (${total.events} tool calls, ${Math.round(total.savedChars / 1_000_000)} million characters).`);
    }
    return total;
  }
}
