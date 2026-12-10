import type { KanbanBoard, KanbanCardDetail, KanbanCardView } from "@catervas/daemon";

/*
 * The rules of the board page that need no screen: where a moved card lands,
 * how a due day is worded, and which cards a search finds. Kept apart from the
 * page so that the tests can check them.
 */

/** A column's cards, from the top. Sub-cards sit inside their card, not in a column. */
export function cardsIn(board: KanbanBoard, columnId: string): KanbanCardView[] {
  return board.cards.filter((card) => card.columnId === columnId && !card.parentId).sort((a, b) => a.position - b.position);
}

/** A card's sub-cards, in their order. */
export function subCardsOf(board: KanbanBoard, cardId: string): KanbanCardView[] {
  return board.cards.filter((card) => card.parentId === cardId).sort((a, b) => a.position - b.position);
}

/** How deep cards go: a card of the board, its sub-cards and their sub-cards (KANBAN_LIMITS.levels in the daemon). */
export const CARD_LEVELS = 3;

/** A card's level among the cards the board shows: 1 for a card of the board, 2 for its sub-card, 3 for a sub-card of that. */
export function cardLevel(board: KanbanBoard, card: KanbanCardView): number {
  let level = 1;
  for (let at = card; at.parentId && level < 8; level++) {
    const up = board.cards.find((each) => each.id === at.parentId);
    if (!up) return level + 1;
    at = up;
  }
  return level;
}

/** Every card under a card that the board shows, at every level. */
export function cardsUnder(board: KanbanBoard, cardId: string): KanbanCardView[] {
  const found: KanbanCardView[] = [];
  for (let level = [cardId]; level.length > 0 && found.length < board.cards.length; ) {
    const next = board.cards.filter((each) => each.parentId !== null && level.includes(each.parentId));
    found.push(...next);
    level = next.map((each) => each.id);
  }
  return found;
}

/** How many levels a card and the cards under it take: 1 for a card with no sub-cards, 2 when its sub-cards hold none. */
export function cardDepth(board: KanbanBoard, cardId: string): number {
  const subs = subCardsOf(board, cardId);
  return 1 + (subs.length === 0 ? 0 : Math.max(...subs.map((sub) => cardDepth(board, sub.id))));
}

/**
 * The cards a card of the board can be put inside: not the card itself, not a card under it, and one where the card
 * and everything under it stay within CARD_LEVELS.
 */
export function insideChoices(board: KanbanBoard, card: KanbanCardView): KanbanCardView[] {
  const under = new Set(cardsUnder(board, card.id).map((each) => each.id));
  const depth = cardDepth(board, card.id);
  return board.cards.filter((each) => each.id !== card.id && !under.has(each.id) && cardLevel(board, each) + depth <= CARD_LEVELS);
}

/** An epic's state in the words the board shows. */
export function epicStateWords(state: NonNullable<KanbanCardView["epic"]>["state"]): string {
  return { draft: "Draft", running: "Running", paused: "Paused", done: "Done" }[state];
}

/** Whether a card waits for a card that is not done yet. */
export function isWaiting(card: KanbanCardView): boolean {
  return card.waitsFor.some((wait) => !wait.done);
}

/**
 * The cards a card can be made to wait for: not the card itself, not a card above or under it, and not one it waits
 * for already. A circle of waits is refused by Catervas when it is saved.
 */
export function waitChoices(board: KanbanBoard, card: KanbanCardView): KanbanCardView[] {
  const under = new Set(cardsUnder(board, card.id).map((each) => each.id));
  const above = new Set<string>();
  for (let at = card; at.parentId && above.size < 8; ) {
    above.add(at.parentId);
    const up = board.cards.find((each) => each.id === at.parentId);
    if (!up) break;
    at = up;
  }
  const taken = new Set(card.waitsFor.map((wait) => wait.id));
  return board.cards.filter((each) => each.id !== card.id && !under.has(each.id) && !above.has(each.id) && !taken.has(each.id));
}

/** The column a finished card goes to, as Catervas finds it: the first called "Done", "Finished" or "Complete(d)". */
export function finishedColumnOf(board: KanbanBoard): KanbanBoard["columns"][number] | null {
  return board.columns.find((column) => /^(done|finished|complete(d)?)$/i.test(column.name.trim())) ?? null;
}

/** A line of a card's timeline: a day's heading, a change to the card, or a comment. */
export type TimelineEntry =
  | { kind: "day"; key: string; words: string }
  | {
      kind: "change" | "comment";
      key: string;
      at: number;
      text: string;
      agent: { id: string; name: string } | null;
      person: { id: string; name: string } | null;
    };

/**
 * A card's comments and history in one timeline, oldest first, starting with when it was made, with a heading for
 * each day. A change by an agent is named by the agent; one by a person, by the person.
 */
export function timeline(card: KanbanCardDetail, now: Date = new Date()): TimelineEntry[] {
  const made: TimelineEntry = {
    kind: "change",
    key: "made",
    at: card.createdAt,
    text: "made this card",
    agent: card.createdBy && card.createdBy !== "owner" && !card.createdByPerson ? { id: card.createdBy, name: card.createdBy } : null,
    person: card.createdByPerson,
  };
  const lines: TimelineEntry[] = [
    made,
    ...card.history.map<TimelineEntry>((line) => ({
      kind: "change",
      key: `h${line.id}`,
      at: line.at,
      text: line.what,
      agent: line.by?.kind === "agent" ? { id: line.by.name, name: line.by.name } : null,
      person: line.by?.kind === "person" ? { id: line.by.id, name: line.by.name } : null,
    })),
    ...card.comments.map<TimelineEntry>((comment) => ({
      kind: "comment",
      key: comment.id,
      at: comment.createdAt,
      text: comment.body,
      agent: comment.author,
      person: comment.person,
    })),
  ].sort((a, b) => ((a as { at: number }).at - (b as { at: number }).at) || (a.kind === "change" && b.kind === "comment" ? -1 : 0));
  const out: TimelineEntry[] = [];
  let day = "";
  for (const line of lines) {
    const at = new Date((line as { at: number }).at);
    const key = `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`;
    if (key !== day) {
      day = key;
      out.push({ kind: "day", key: `d${key}`, words: dayWords(at, now) });
    }
    out.push(line);
  }
  return out;
}

/** "Today", "Yesterday", or a day such as "Mon 24 Nov", with the year when it is not this one. */
function dayWords(at: Date, now: Date): string {
  const start = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((start(now) - start(at)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][at.getDay()];
  return `${weekday} ${at.getDate()} ${MONTHS[at.getMonth()]}${at.getFullYear() === now.getFullYear() ? "" : ` ${at.getFullYear()}`}`;
}

/**
 * The board as it will be once a card has moved to a place in a column, so
 * that the page can show the move before Catervas has answered. The places of
 * both columns are numbered again from 0, as Catervas numbers them.
 */
export function moveCardLocally(board: KanbanBoard, cardId: string, columnId: string, index: number): KanbanBoard {
  const card = board.cards.find((each) => each.id === cardId);
  if (!card || !board.columns.some((column) => column.id === columnId)) return board;
  const placed = new Map<string, { columnId: string; position: number }>();
  const from = cardsIn(board, card.columnId).filter((each) => each.id !== cardId);
  if (card.columnId !== columnId) from.forEach((each, position) => placed.set(each.id, { columnId: each.columnId, position }));
  const into = cardsIn(board, columnId).filter((each) => each.id !== cardId);
  into.splice(Math.max(0, Math.min(index, into.length)), 0, card);
  into.forEach((each, position) => placed.set(each.id, { columnId, position }));
  const cards = board.cards.map((each) => {
    const place = placed.get(each.id);
    return place ? { ...each, ...place } : each;
  });
  const order = new Map(board.columns.map((column) => [column.id, column.position]));
  cards.sort((a, b) => (order.get(a.columnId) ?? 0) - (order.get(b.columnId) ?? 0) || a.position - b.position);
  // The board holds only a page of each column, so a column's count changes by the card that left or came, and is
  // never counted from the cards held.
  const moves = card.columnId !== columnId && !card.parentId;
  const step = (id: string) => (!moves ? 0 : id === columnId ? 1 : id === card.columnId ? -1 : 0);
  return {
    ...board,
    cards,
    columns: board.columns.map((column) => ({ ...column, count: Math.max(0, column.count + step(column.id)) })),
  };
}

/** Where a moved card lands, as the board page says it: the top or the bottom of a column, or a place among the column's other cards shown. */
export type ShownPlace = "top" | "bottom" | number;

/**
 * The place to tell Catervas for a card moved to a place among the cards a column shows. The column on the disk
 * can hold more cards than its page shows, so a place among the shown cards is told as the card it lands just
 * before, or just after for the end of the page; the top and the bottom are the top and the bottom of the whole
 * column.
 */
export function placeToSend(board: KanbanBoard, cardId: string, columnId: string, place: ShownPlace): { index?: number; before?: string; after?: string } {
  if (place === "top") return { index: 0 };
  if (place === "bottom") return {};
  const others = cardsIn(board, columnId).filter((each) => each.id !== cardId);
  if (others.length === 0) return {};
  const at = Math.max(0, Math.floor(place));
  return at < others.length ? { before: others[at]!.id } : { after: others[others.length - 1]!.id };
}

/** The page of a column a board shows: where it starts from the newest card, how many cards match, and how many a page holds. */
export function pageOf(board: KanbanBoard, columnId: string): { offset: number; matching: number; size: number } {
  const page = board.pages?.columns[columnId];
  const count = board.columns.find((column) => column.id === columnId)?.count ?? 0;
  return { offset: page?.offset ?? 0, matching: page?.matching ?? count, size: board.pages?.size ?? Number.MAX_SAFE_INTEGER };
}

/** How a "whose cards" choice is told to Catervas: "agents", the holders wanted joined by commas, or null for everyone's. */
export function heldWords(whose: "everyone" | "me" | "agents" | { personId: string }, you: { personId: string; role: "owner" | "member" | null } | null): string | null {
  if (whose === "everyone") return null;
  if (whose === "agents") return "agents";
  if (whose === "me") {
    const mine = you ? [`person:${you.personId}`, ...(you.role === "owner" ? ["owner"] : [])] : [];
    // Nobody to match still narrows the board, to no cards, as the choice does on the page.
    return mine.length > 0 ? mine.join(",") : "person:";
  }
  return `person:${whose.personId}`;
}

/** Today on this computer, as "YYYY-MM-DD". */
export function today(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Days from one "YYYY-MM-DD" to another. */
function daysBetween(from: string, to: string): number {
  const at = (text: string) => {
    const [year, month, day] = text.split("-").map(Number);
    return Date.UTC(year!, month! - 1, day!);
  };
  return Math.round((at(to) - at(from)) / 86_400_000);
}

/**
 * A due day as a person says it, and whether it has passed. A
 * day that has passed is shown in red; "Today" and "Tomorrow" are named.
 */
export function dueWords(dueDate: string, now: string = today()): { words: string; overdue: boolean } {
  const days = daysBetween(now, dueDate);
  const [year, month, day] = dueDate.split("-").map(Number);
  const date = `${day} ${MONTHS[month! - 1]}${year === Number(now.slice(0, 4)) ? "" : ` ${year}`}`;
  if (days === 0) return { words: "Today", overdue: false };
  if (days === 1) return { words: "Tomorrow", overdue: false };
  if (days === -1) return { words: "Yesterday", overdue: true };
  return { words: date, overdue: days < 0 };
}

/**
 * Whether a card matches what was typed in the board's search: every word must
 * appear in its title, description, labels or the name of who it is given to.
 */
export function cardMatches(card: KanbanCardView, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const who = card.assignee === null ? "" : card.assignee.kind === "owner" ? "you owner" : card.assignee.name;
  const haystack = `${card.title} ${card.description} ${card.labels.join(" ")} ${who}`.toLowerCase();
  return words.every((word) => haystack.includes(word));
}

/**
 * Where a dragged card would land in a column, from how far down the column
 * the pointer is: before the first card whose middle is below the pointer.
 * `middles` are the middles of the column's other cards, from the top.
 */
export function dropIndex(middles: number[], pointerY: number): number {
  const index = middles.findIndex((middle) => pointerY < middle);
  return index === -1 ? middles.length : index;
}
