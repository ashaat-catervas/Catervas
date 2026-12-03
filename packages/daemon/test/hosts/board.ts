import { describe, expect, it } from "vitest";
import { Kanban } from "../../src/kanban.js";
import type { TestHost } from "./host.js";
import { places } from "./places.js";
import { agent, group } from "./store.js";

/** What the board of cards must do over any host's database. */
export function describeBoard(host: TestHost): void {
  describe(`${host.name}: the board of cards`, () => {
    const opened = places(host);
    const setUp = () => {
      const { store, reopen } = opened.open();
      store.saveGroup(group());
      const ada = agent("ag_ada", "Ada", "grp_host");
      store.insertAgent(ada, "stopped");
      const members = () => [{ id: ada.id, name: ada.name }];
      return { store, reopen, members, kanban: new Kanban(store, members) };
    };

    it("starts with its columns, and keeps cards, their places and comments when opened again", () => {
      const { reopen, members, kanban } = setUp();
      const board = kanban.board("grp_host");
      expect(board.columns.length).toBeGreaterThan(1);
      const [first, second] = board.columns;
      const one = kanban.addCard("grp_host", { title: "First card", description: "what to do" }, null);
      const two = kanban.addCard("grp_host", { title: "Second card", assignee: "ag_ada", labels: ["Cloud"] }, null);
      kanban.moveCard("grp_host", one.id, second!.id, 0, null);
      kanban.comment("grp_host", two.id, "Started on it.", { id: "ag_ada", name: "Ada" });

      const again = new Kanban(reopen(), members);
      const read = again.board("grp_host");
      expect(read.columns.map((column) => column.name)).toEqual(board.columns.map((column) => column.name));
      expect(read.cards.find((card) => card.id === one.id)).toMatchObject({ title: "First card", columnId: second!.id });
      expect(read.cards.find((card) => card.id === two.id)).toMatchObject({ columnId: first!.id, assignee: { id: "ag_ada", name: "Ada" }, labels: ["Cloud"] });
      const detail = again.card("grp_host", two.id);
      expect(detail.comments.map((comment) => comment.body)).toEqual(["Started on it."]);
    });

    it("keeps the order of cards in a column", () => {
      const { kanban } = setUp();
      const column = kanban.board("grp_host").columns[0]!;
      const titles = ["a", "b", "c"].map((title) => kanban.addCard("grp_host", { title, columnId: column.id }, null));
      kanban.moveCard("grp_host", titles[2]!.id, column.id, 0, null);
      const order = kanban.board("grp_host").cards.filter((card) => card.columnId === column.id).map((card) => card.title);
      expect(order).toEqual(["c", "a", "b"]);
    });
  });
}
