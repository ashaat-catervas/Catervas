/*
 * The emojis a page can have, for the emoji chooser beside a page's title (connected pages, stage 2b). The list and
 * the words that find each emoji come from emojilib (MIT), which is only data: the chooser itself is drawn here, in
 * the dashboard's own look, and asks nothing of any other computer.
 */

export interface EmojiEntry {
  emoji: string;
  /** Words that find it, its name first, such as "blue book", "read", "library". */
  words: string[];
}

/** The list, from emojilib's data, in its own order. Emojis this browser cannot draw as one emoji are left out. */
export function emojiEntries(data: Record<string, string[]>, canDraw: (emoji: string) => boolean = () => true): EmojiEntry[] {
  return Object.entries(data)
    .filter(([emoji]) => canDraw(emoji))
    .map(([emoji, words]) => ({ emoji, words: words.map((word) => word.replace(/_/g, " ").toLowerCase()) }));
}

/** Whether this browser knows the emoji as one, which newer emojis on older computers are not. */
export function browserDraws(emoji: string): boolean {
  try {
    return new RegExp("^\\p{RGI_Emoji}$", "v").test(emoji);
  } catch {
    // A browser without this test is old; every emoji is offered and it draws what it can.
    return true;
  }
}

/** Load the list the first time the chooser opens, so that its data is not part of every visit's download. */
let loading: Promise<EmojiEntry[]> | null = null;
export function loadEmojis(): Promise<EmojiEntry[]> {
  loading ??= import("emojilib").then((module) => emojiEntries(module.default as Record<string, string[]>, browserDraws));
  return loading;
}

/**
 * The emojis that match what was typed. Each word typed must begin one of an emoji's words (or one of the words of
 * a name of several words). Those whose name begins with what was typed come first, then those with a word equal
 * to it, then the rest, each in the list's own order.
 */
export function searchEmojis(entries: EmojiEntry[], query: string, limit = 80): EmojiEntry[] {
  const typed = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (typed.length === 0) return entries.slice(0, limit);
  const scored: { entry: EmojiEntry; score: number; index: number }[] = [];
  entries.forEach((entry, index) => {
    const parts = entry.words.flatMap((word) => [word, ...word.split(" ").slice(1)]);
    if (!typed.every((word) => parts.some((part) => part.startsWith(word)))) return;
    const whole = typed.join(" ");
    const name = entry.words[0] ?? "";
    const score = name.startsWith(whole) ? 0 : entry.words.includes(whole) ? 1 : 2;
    scored.push({ entry, score, index });
  });
  return scored
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .slice(0, limit)
    .map((each) => each.entry);
}

/** The emojis chosen lately, newest first, without repeats, at most `most`. */
export function rememberEmoji(recent: string[], chosen: string, most = 16): string[] {
  return [chosen, ...recent.filter((emoji) => emoji !== chosen)].slice(0, most);
}

const RECENT_KEY = "catervas.emoji.recent";

export function recentEmojis(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(saved) ? saved.filter((each): each is string => typeof each === "string").slice(0, 16) : [];
  } catch {
    return [];
  }
}

export function saveRecentEmoji(chosen: string): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(rememberEmoji(recentEmojis(), chosen)));
  } catch {
    // Remembered for this visit only.
  }
}

/** The step an arrow key takes in a grid of `columns`, kept inside a list of `count`. */
export function gridStep(at: number, key: string, columns: number, count: number): number {
  if (count === 0) return -1;
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : key === "ArrowDown" ? columns : key === "ArrowUp" ? -columns : 0;
  if (at < 0) return 0;
  const next = at + step;
  return next < 0 || next >= count ? at : next;
}
