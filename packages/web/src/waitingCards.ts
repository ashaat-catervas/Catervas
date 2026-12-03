import type { KanbanBoard, KanbanCardView } from "@catervas/daemon";

/** A board card that waits on the person reading, with the name of the column it is in. */
export interface CardForYou {
  card: KanbanCardView;
  columnName: string;
}

/** A column whose cards are finished, so that nothing in it waits on anyone: "Done", or a cancelled pile. */
export function isFinishedColumn(name: string): boolean {
  return /^(done|finished|complete(d)?|cancel(l)?ed)$/i.test(name.trim());
}

/**
 * The cards of a workspace's board that wait on the person reading: given to "the person", which means the
 * workspace's Owners, when the reader is an Owner, or given to the reader by name, not in a finished column, and
 * not answered or marked done.
 * `you` is null on a person's own computer, where the one person is the Owner. They come newest first, the card made
 * last at the top, and cards made at the same moment in the board's own order. Until 2026-11-26 they came in the
 * board's order, which put the oldest request at the top.
 */
export function cardsWaitingOnYou(board: KanbanBoard | undefined, you: { personId: string; role: "owner" | "member" | null } | null): CardForYou[] {
  if (!board) return [];
  const columns = new Map(board.columns.map((column) => [column.id, column]));
  // A board read a page at a time lists every card that can wait on a person apart, whichever page it is on.
  return (board.waiting ?? board.cards)
    .filter((card) => cardWaitsOnYou(board, card, you))
    .sort(
      (a, b) =>
        b.createdAt - a.createdAt ||
        columns.get(a.columnId)!.position - columns.get(b.columnId)!.position ||
        a.position - b.position,
    )
    .map((card) => ({ card, columnName: columns.get(card.columnId)!.name }));
}

/** Whether one card of the board waits on the person reading, by the same rule as `cardsWaitingOnYou`. */
export function cardWaitsOnYou(board: KanbanBoard, card: KanbanCardView, you: { personId: string; role: "owner" | "member" | null } | null): boolean {
  const column = board.columns.find((each) => each.id === card.columnId);
  if (!column || isFinishedColumn(column.name)) return false;
  // A question answered, or a card marked done, waits no more, even on a board with no finished column.
  if (card.ask?.answer) return false;
  const holder = card.assignee;
  if (!holder) return false;
  if (holder.kind === "owner") return you === null || you.role === "owner";
  return holder.kind === "person" && you !== null && holder.id === you.personId;
}

/** A card's answer in words, as the chat shows it once the question was answered: "Yes", the choices, the words. */
export function cardAnswerWords(card: KanbanCardView): string | null {
  const answer = card.ask?.answer;
  if (!answer) return null;
  const said = [answer.choices.join(", "), answer.text.trim()].filter((part) => part !== "").join(". ");
  if (card.ask?.kind === "action") return said === "" ? "Done" : `Done. ${said}`;
  return said === "" ? "Done" : said;
}

/**
 * The approvals agents wait on, newest first like the cards. One asked with no time, as from an older daemon, counts as
 * the oldest; requests asked at the same moment keep the order they came in.
 */
export function approvalsNewestFirst<T extends { permission: { askedAt?: number } }>(list: T[]): T[] {
  return list
    .map((each, index) => ({ each, index }))
    .sort((a, b) => (b.each.permission.askedAt ?? 0) - (a.each.permission.askedAt ?? 0) || a.index - b.index)
    .map(({ each }) => each);
}

/**
 * Who gave a card, in words for the reader: the agent or the other person who made it. A card the reader made, or
 * one the workspace's owner made where nobody else is named, says nothing, because "from Owner" told the owner
 * nothing on 2026-11-23.
 */
export function givenBy(card: KanbanCardView, youId: string | null = null): string | null {
  if (card.createdByPerson) return card.createdByPerson.id === youId ? null : card.createdByPerson.name;
  if (!card.createdBy || /^owner$/i.test(card.createdBy)) return null;
  return card.createdBy;
}
