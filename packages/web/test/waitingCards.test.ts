import { describe, expect, it } from "vitest";
import type { KanbanBoard, KanbanCardView } from "@catervas/daemon";
import { approvalsNewestFirst, cardAnswerWords, cardsWaitingOnYou, cardWaitsOnYou, givenBy, isFinishedColumn } from "../src/waitingCards";

const card = (id: string, columnId: string, position: number, assignee: KanbanCardView["assignee"], more: Partial<KanbanCardView> = {}): KanbanCardView =>
  ({ id, columnId, title: `Card ${id}`, description: "", assignee, dueDate: null, labels: [], position, revision: 1, commentCount: 0, createdAt: 0, createdBy: null, updatedAt: 0, updatedBy: null, createdByPerson: null, updatedByPerson: null, ...more }) as KanbanCardView;
const column = (id: string, name: string, position: number) => ({ id, name, position, count: 0, updatedAt: 0, updatedBy: null });

const board = {
  groupId: "g",
  rules: {} as KanbanBoard["rules"],
  people: [],
  columns: [column("todo", "To do", 0), column("owner", "Owner's tasks", 1), column("done", "Done", 2)],
  cards: [
    card("a", "owner", 1, { kind: "owner" }, { createdBy: "Product-manager" }),
    card("b", "owner", 0, { kind: "owner" }),
    card("c", "done", 0, { kind: "owner" }),
    card("d", "todo", 0, { kind: "agent", id: "ag1", name: "Dev" }),
    card("e", "todo", 1, { kind: "person", id: "p2", name: "Sam" }),
    card("f", "todo", 2, null),
  ],
} as KanbanBoard;

// Until 2026-11-23 Waiting on you listed only agents' questions and spending notices; a card given to the person,
// such as one in "Owner's tasks", showed only on the board.
describe("cards on the board that wait on the person", () => {
  it("lists the cards given to the person and not finished, in the board's order", () => {
    expect(cardsWaitingOnYou(board, null).map((each) => [each.card.id, each.columnName])).toEqual([
      ["b", "Owner's tasks"],
      ["a", "Owner's tasks"],
    ]);
  });

  it("gives an Owner the person's cards, and a Member only the cards given to them by name", () => {
    expect(cardsWaitingOnYou(board, { personId: "p1", role: "owner" }).map((each) => each.card.id)).toEqual(["b", "a"]);
    expect(cardsWaitingOnYou(board, { personId: "p2", role: "member" }).map((each) => each.card.id)).toEqual(["e"]);
  });

  it("knows finished columns, and who gave a card", () => {
    expect(["Done", "done ", "Cancelled", "Canceled", "Completed"].every(isFinishedColumn)).toBe(true);
    expect(isFinishedColumn("Doing")).toBe(false);
    expect(givenBy(board.cards[0]!)).toBe("Product-manager");
    expect(givenBy(board.cards[1]!)).toBeNull();
    // The owner's own cards say nothing, rather than "from Owner".
    expect(givenBy(card("x", "owner", 0, { kind: "owner" }, { createdBy: "Owner" }))).toBeNull();
    expect(givenBy(card("y", "owner", 0, { kind: "owner" }, { createdByPerson: { id: "p1", name: "Ada" } }), "p1")).toBeNull();
    expect(givenBy(card("z", "owner", 0, { kind: "owner" }, { createdByPerson: { id: "p2", name: "Sam" } }), "p1")).toBe("Sam");
    expect(cardsWaitingOnYou(undefined, null)).toEqual([]);
  });
});

// Until 2026-11-26 Waiting on you listed the oldest request at the top; the owner asked for the newest first.
describe("the newest request first", () => {
  it("lists cards by when they were made, newest first, and cards made at the same moment in the board's order", () => {
    const dated = {
      ...board,
      cards: [
        card("old", "todo", 0, { kind: "owner" }, { createdAt: 100 }),
        card("new", "owner", 5, { kind: "owner" }, { createdAt: 300 }),
        card("mid2", "owner", 1, { kind: "owner" }, { createdAt: 200 }),
        card("mid1", "owner", 0, { kind: "owner" }, { createdAt: 200 }),
      ],
    } as KanbanBoard;
    expect(cardsWaitingOnYou(dated, null).map((each) => each.card.id)).toEqual(["new", "mid1", "mid2", "old"]);
  });

  it("lists approvals newest first, one with no time last, and keeps the order of those asked at the same moment", () => {
    const asked = (id: string, askedAt?: number) => ({ permission: { id, askedAt } });
    const list = [asked("a", 100), asked("none"), asked("b", 300), asked("c", 200), asked("d", 200)];
    expect(approvalsNewestFirst(list).map((each) => each.permission.id)).toEqual(["b", "c", "d", "a", "none"]);
    expect(list.map((each) => each.permission.id)).toEqual(["a", "none", "b", "c", "d"]);
  });
});

// Since 2026-11-23 a card's question is answered on Waiting on you, and an ordinary card is marked done there.
describe("cards answered on Waiting on you", () => {
  it("leaves out a question once it is answered, and a card once it is marked done, even on a board with no Done column", () => {
    const answer = { text: "", choices: ["Yes"], at: 1, person: null };
    const ask = (answered: boolean): KanbanCardView["ask"] => ({ kind: "yes-no", choices: ["Yes", "No"], multiple: false, button: null, askedBy: null, answer: answered ? answer : null });
    const plain = {
      ...board,
      columns: [column("todo", "To do", 0)],
      cards: [
        card("q1", "todo", 0, { kind: "owner" }, { ask: ask(false) }),
        card("q2", "todo", 1, { kind: "owner" }, { ask: ask(true) }),
        card("m", "todo", 2, { kind: "owner" }, { ask: { kind: "none", choices: [], multiple: false, button: null, askedBy: null, answer } }),
      ],
    } as KanbanBoard;
    expect(cardsWaitingOnYou(plain, null).map((each) => each.card.id)).toEqual(["q1"]);
  });
});

// Since 2026-11-26 a question from ask_the_person shows in the chat it was asked from too, read from the same card.
describe("a card's question shown in the chat", () => {
  it("is answerable there only by whom it waits on, and says the answer in words once answered", () => {
    expect(cardWaitsOnYou(board, board.cards[0]!, null)).toBe(true);
    expect(cardWaitsOnYou(board, board.cards[2]!, null)).toBe(false);
    expect(cardWaitsOnYou(board, board.cards[4]!, { personId: "p1", role: "owner" })).toBe(false);
    expect(cardWaitsOnYou(board, board.cards[4]!, { personId: "p2", role: "member" })).toBe(true);
    const asked = (kind: "yes-no" | "action" | "text", answer: { text: string; choices: string[] } | null): KanbanCardView =>
      card("q", "owner", 0, { kind: "owner" }, {
        ask: { kind, choices: [], multiple: false, button: null, askedBy: null, answer: answer && { ...answer, at: 1, person: null } },
      });
    expect(cardAnswerWords(asked("yes-no", null))).toBeNull();
    expect(cardAnswerWords(asked("yes-no", { text: "but only the small ones", choices: ["Yes"] }))).toBe("Yes. but only the small ones");
    expect(cardAnswerWords(asked("action", { text: "", choices: [] }))).toBe("Done");
    expect(cardAnswerWords(asked("text", { text: " Penny ", choices: [] }))).toBe("Penny");
  });
});
