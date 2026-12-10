import { describe, expect, it } from "vitest";
import type { KanbanBoard, KanbanCardView } from "@catervas/daemon";
import { cardDepth, cardLevel, cardMatches, cardsIn, cardsUnder, insideChoices, isWaiting, waitChoices, dropIndex, dueWords, finishedColumnOf, heldWords, moveCardLocally, pageOf, placeToSend, subCardsOf, timeline } from "../src/kanbanBoard";

function card(id: string, columnId: string, position: number, extra: Partial<KanbanCardView> = {}): KanbanCardView {
  return {
    id,
    columnId,
    title: id,
    description: "",
    assignee: null,
    dueDate: null,
    labels: [],
    position,
    revision: 1,
    commentCount: 0,
    createdAt: 0,
    createdBy: null,
    updatedAt: 0,
    updatedBy: null,
    waitsFor: [],
    epic: null,
    ...extra,
  } as KanbanCardView;
}

const board: KanbanBoard = {
  groupId: "grp_1",
  rules: { tellAssignee: true },
  columns: [
    { id: "todo", name: "To do", position: 0, count: 3, updatedAt: 0, updatedBy: null },
    { id: "doing", name: "Doing", position: 1, count: 1, updatedAt: 0, updatedBy: null },
  ],
  cards: [card("a", "todo", 0), card("b", "todo", 1), card("c", "todo", 2), card("d", "doing", 0)],
};

const order = (all: KanbanBoard, column: string) => cardsIn(all, column).map((each) => `${each.id}${each.position}`);

describe("moving a card on the page before Catervas answers", () => {
  it("moves a card within its column and numbers the places again", () => {
    expect(order(moveCardLocally(board, "c", "todo", 0), "todo")).toEqual(["c0", "a1", "b2"]);
    expect(order(moveCardLocally(board, "a", "todo", 2), "todo")).toEqual(["b0", "c1", "a2"]);
  });

  it("moves a card to another column, closing its gap and counting both columns again", () => {
    const moved = moveCardLocally(board, "b", "doing", 1);
    expect(order(moved, "todo")).toEqual(["a0", "c1"]);
    expect(order(moved, "doing")).toEqual(["d0", "b1"]);
    expect(moved.columns.map((column) => column.count)).toEqual([2, 2]);
  });

  it("keeps a place past the end at the bottom, and leaves the board alone for an unknown card or column", () => {
    expect(order(moveCardLocally(board, "a", "doing", 99), "doing")).toEqual(["d0", "a1"]);
    expect(moveCardLocally(board, "nope", "doing", 0)).toBe(board);
    expect(moveCardLocally(board, "a", "nope", 0)).toBe(board);
  });
});

describe("moving a card on a board shown a page of each column at a time", () => {
  // To do holds 45 cards on the disk; the page holds a, b and c of them.
  const paged: KanbanBoard = {
    ...board,
    columns: [{ ...board.columns[0]!, count: 45 }, board.columns[1]!],
    pages: { size: 20, columns: { todo: { offset: 20, matching: 45 }, doing: { offset: 0, matching: 1 } } },
  };

  it("tells Catervas the card it lands before, or after at the end of the page, and the top and bottom of the whole column", () => {
    expect(placeToSend(paged, "d", "todo", 0)).toEqual({ before: "a" });
    expect(placeToSend(paged, "d", "todo", 2)).toEqual({ before: "c" });
    expect(placeToSend(paged, "d", "todo", 3)).toEqual({ after: "c" });
    // Within its own column the card itself is not counted, as Catervas does not count it.
    expect(placeToSend(paged, "a", "todo", 1)).toEqual({ before: "c" });
    expect(placeToSend(paged, "a", "todo", "top")).toEqual({ index: 0 });
    expect(placeToSend(paged, "a", "doing", "bottom")).toEqual({});
    expect(placeToSend({ ...paged, cards: [] }, "x", "doing", 0)).toEqual({});
  });

  it("changes the counts by the card that moved, never counting them from the page", () => {
    const moved = moveCardLocally(paged, "b", "doing", 1);
    expect(moved.columns.map((column) => column.count)).toEqual([44, 2]);
    expect(moveCardLocally(paged, "b", "todo", 0).columns.map((column) => column.count)).toEqual([45, 1]);
    expect(moved.pages).toBe(paged.pages);
  });

  it("reads where each column's page starts and how many of its cards match", () => {
    expect(pageOf(paged, "todo")).toEqual({ offset: 20, matching: 45, size: 20 });
    // A board read whole, as from an older Catervas, is one page.
    expect(pageOf(board, "todo")).toEqual({ offset: 0, matching: 3, size: Number.MAX_SAFE_INTEGER });
  });

  it("words the \"whose cards\" choice as Catervas reads it", () => {
    const owner = { personId: "p1", role: "owner" as const };
    expect(heldWords("everyone", owner)).toBeNull();
    expect(heldWords("agents", owner)).toBe("agents");
    expect(heldWords("me", owner)).toBe("person:p1,owner");
    expect(heldWords("me", { personId: "p2", role: "member" })).toBe("person:p2");
    expect(heldWords({ personId: "p3" }, owner)).toBe("person:p3");
    expect(heldWords("me", null)).toBe("person:");
  });
});

describe("a card's due day", () => {
  it("names today, tomorrow and yesterday, and marks a passed day as overdue", () => {
    expect(dueWords("2026-11-16", "2026-11-16")).toEqual({ words: "Today", overdue: false });
    expect(dueWords("2026-11-17", "2026-11-16")).toEqual({ words: "Tomorrow", overdue: false });
    expect(dueWords("2026-11-15", "2026-11-16")).toEqual({ words: "Yesterday", overdue: true });
    expect(dueWords("2026-11-02", "2026-11-16")).toEqual({ words: "2 Nov", overdue: true });
    expect(dueWords("2027-01-05", "2026-11-16")).toEqual({ words: "5 Jan 2027", overdue: false });
  });
});

describe("searching the board", () => {
  const found = card("x", "todo", 0, {
    title: "Fix rounding",
    labels: ["Billing"],
    assignee: { kind: "agent", id: "ag_1", name: "Billing fixes" },
  });
  it("finds a card when every word appears in its title, labels or who it is given to", () => {
    expect(cardMatches(found, "")).toBe(true);
    expect(cardMatches(found, "rounding billing")).toBe(true);
    expect(cardMatches(found, "fixes")).toBe(true);
    expect(cardMatches(found, "rounding website")).toBe(false);
  });
});

describe("where a dragged card lands", () => {
  it("lands before the first card whose middle is below the pointer", () => {
    expect(dropIndex([10, 50, 90], 5)).toBe(0);
    expect(dropIndex([10, 50, 90], 60)).toBe(2);
    expect(dropIndex([10, 50, 90], 100)).toBe(3);
    expect(dropIndex([], 100)).toBe(0);
  });
});

describe("sub-cards on the page", () => {
  const withSubs: KanbanBoard = {
    ...board,
    columns: [...board.columns, { id: "done", name: "Done", position: 2, count: 0, updatedAt: 0, updatedBy: null }],
    cards: [...board.cards, card("s2", "done", 1, { parentId: "a" }), card("s1", "todo", 0, { parentId: "a" })],
  };

  it("keeps sub-cards out of the columns, and lists them under their card in their order", () => {
    expect(cardsIn(withSubs, "todo").map((each) => each.id)).toEqual(["a", "b", "c"]);
    expect(cardsIn(withSubs, "done")).toEqual([]);
    expect(subCardsOf(withSubs, "a").map((each) => each.id)).toEqual(["s1", "s2"]);
    expect(finishedColumnOf(withSubs)?.id).toBe("done");
  });

  it("knows each card's level, the cards under it, and where it can go within three levels", () => {
    const deep: KanbanBoard = { ...withSubs, cards: [...withSubs.cards, card("t1", "todo", 0, { parentId: "s1" })] };
    const byId = (id: string) => deep.cards.find((each) => each.id === id)!;
    expect([cardLevel(deep, byId("a")), cardLevel(deep, byId("s1")), cardLevel(deep, byId("t1"))]).toEqual([1, 2, 3]);
    expect(cardsUnder(deep, "a").map((each) => each.id).sort()).toEqual(["s1", "s2", "t1"]);
    expect([cardDepth(deep, "a"), cardDepth(deep, "s1"), cardDepth(deep, "b")]).toEqual([3, 2, 1]);
    // "a" has two levels under it, so it fits nowhere; "b" fits anywhere but the third level.
    expect(insideChoices(deep, byId("a"))).toEqual([]);
    expect(insideChoices(deep, byId("b")).map((each) => each.id).sort()).toEqual(["a", "c", "d", "s1", "s2"]);
  });

  it("knows when a card waits, and offers only cards it can wait for", () => {
    const deep: KanbanBoard = {
      ...withSubs,
      cards: [...withSubs.cards, card("t1", "todo", 0, { parentId: "s1", waitsFor: [{ id: "b", title: "b", done: false }] })],
    };
    const t1 = deep.cards.find((each) => each.id === "t1")!;
    expect(isWaiting(t1)).toBe(true);
    expect(isWaiting({ ...t1, waitsFor: [{ id: "b", title: "b", done: true }] })).toBe(false);
    // Not itself, not the cards above it ("s1", "a"), and not "b", which it waits for already.
    expect(waitChoices(deep, t1).map((each) => each.id).sort()).toEqual(["c", "d", "s2"]);
    // A card cannot wait for the cards under it.
    expect(waitChoices(deep, deep.cards.find((each) => each.id === "a")!).map((each) => each.id).sort()).toEqual(["b", "c", "d"]);
  });

  it("counts only the cards of the board in a column after a move", () => {
    const moved = moveCardLocally(withSubs, "b", "done", 0);
    expect(moved.columns.find((column) => column.id === "done")!.count).toBe(1);
  });
});

describe("a card's timeline", () => {
  it("puts its making, its history and its comments in order, with a heading for each day", () => {
    const now = new Date(2026, 10, 28, 15, 0);
    const day = (date: number, hour: number) => new Date(2026, 10, date, hour).getTime();
    const entries = timeline(
      {
        ...card("a", "todo", 0, { createdAt: day(27, 9), createdBy: null, createdByPerson: null }),
        comments: [{ id: "c1", author: { id: "ag_1", name: "Ada" }, person: null, body: "Started.", createdAt: day(28, 10) }],
        history: [{ id: 1, what: "moved it from To do to Doing", by: { kind: "agent", name: "Ada" }, at: day(28, 9) }],
        files: [],
        parent: null,
        subCardList: [],
      } as never,
      now,
    );
    expect(entries.map((entry) => (entry.kind === "day" ? `# ${entry.words}` : `${entry.kind}: ${entry.text}`))).toEqual([
      "# Yesterday",
      "change: made this card",
      "# Today",
      "change: moved it from To do to Doing",
      "comment: Started.",
    ]);
  });
});
