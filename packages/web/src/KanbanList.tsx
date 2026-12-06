import { ArrowDown } from "lucide-react";
import { useState } from "react";
import type { AgentView, KanbanBoard, KanbanCardView } from "@catervas/daemon";
import { KanbanPager } from "./KanbanPager";
import { pageOf } from "./kanbanBoard";
import { PersonMark } from "./PersonMark";
import { Seal, StatusPill, statusOf } from "./ui";
import { cardTileMark } from "./cardWork";
import { useCatervas } from "./store";

/** How the List orders the cards inside each column's group. */
export type ListOrder = "board" | "title" | "due" | "given";

/** The cards of one column, in the order the person chose. Cards with no due day or no one to do them come last. */
export function orderCards(cards: KanbanCardView[], order: ListOrder): KanbanCardView[] {
  const by = [...cards];
  const name = (card: KanbanCardView) =>
    card.assignee === null ? null : card.assignee.kind === "owner" ? "You" : card.assignee.name;
  switch (order) {
    case "board":
      return by.sort((a, b) => a.position - b.position);
    case "title":
      return by.sort((a, b) => a.title.localeCompare(b.title));
    case "due":
      return by.sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.position - b.position);
    case "given":
      return by.sort((a, b) => (name(a) ?? "￿").localeCompare(name(b) ?? "￿") || a.position - b.position);
  }
}

/** A due day as people say it, such as "28 Nov", with "Today" and "Overdue" where they apply. */
function dueWords(day: string | null): { text: string; late: boolean } {
  if (!day) return { text: "", late: false };
  const today = new Date().toISOString().slice(0, 10);
  const date = new Date(`${day}T12:00:00`);
  const text = day === today ? "Today" : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return { text, late: day < today };
}

/**
 * The board's cards as rows, grouped by column, as in the owner's design of 2026-11-22: the List tab beside Board.
 * Nothing is copied: a card moved on the board moves here. Pressing a row opens the card, as on the board.
 */
export function KanbanList({
  board,
  cards,
  members,
  onOpen,
  onPage,
}: {
  board: KanbanBoard;
  /** The cards to show, already narrowed by the search and the "whose cards" choice. */
  cards: KanbanCardView[];
  members: AgentView[];
  onOpen: (cardId: string) => void;
  /** Show another page of a column's cards, as the board's columns do. */
  onPage: (columnId: string, offset: number) => void;
}) {
  const [order, setOrder] = useState<ListOrder>("board");
  // What each card's agent does with it, the same mark as on the board's tiles (card kcard_669f08a4a7).
  const marks = useCatervas().cardWorkMarks[board.groupId];
  const heading = (key: ListOrder, label: string, className = "") => (
    <th scope="col" className={`px-3 py-2 text-left text-[12px] font-medium text-ink-3 ${className}`}>
      <button
        className={`inline-flex items-center gap-1 rounded hover:text-ink ${order === key ? "text-ink" : ""}`}
        aria-pressed={order === key}
        title={`Order by ${label.toLowerCase()}`}
        onClick={() => setOrder(order === key ? "board" : key)}
      >
        {label}
        {order === key && <ArrowDown size={12} aria-hidden />}
      </button>
    </th>
  );
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed border-collapse text-[13px]">
        <colgroup>
          <col className="w-[38%]" />
          <col className="w-[18%]" />
          <col className="w-[14%]" />
          <col className="w-[18%]" />
          <col className="w-[12%]" />
        </colgroup>
        <thead className="border-b border-line">
          <tr>
            {heading("title", "Card", "pl-4")}
            {heading("given", "Given to")}
            <th scope="col" className="px-3 py-2 text-left text-[12px] font-medium text-ink-3">
              Status
            </th>
            <th scope="col" className="px-3 py-2 text-left text-[12px] font-medium text-ink-3">
              Labels
            </th>
            {heading("due", "Due", "pr-4")}
          </tr>
        </thead>
        {board.columns.map((column) => {
          const inColumn = orderCards(
            cards.filter((card) => card.columnId === column.id),
            order,
          );
          const page = pageOf(board, column.id);
          return (
            <tbody key={column.id} className="border-b border-line last:border-b-0">
              <tr>
                <th scope="rowgroup" colSpan={5} className="bg-sunken px-4 py-2 text-left text-[13px] font-semibold">
                  {column.name} <span className="tabular font-normal text-ink-3">· {page.matching}</span>
                </th>
              </tr>
              {inColumn.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-2.5 text-[12px] text-ink-3">
                    No cards
                  </td>
                </tr>
              )}
              {inColumn.map((card) => {
                const assignee = card.assignee;
                const agent = assignee?.kind === "agent" ? members.find((each) => each.id === assignee.id) : undefined;
                const due = dueWords(card.dueDate);
                return (
                  <tr key={card.id} className="cursor-pointer border-t border-line hover:bg-hover" onClick={() => onOpen(card.id)}>
                    <td className="py-2.5 pr-3 pl-4">
                      <button
                        className="block w-full truncate text-left font-medium"
                        title={card.title}
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpen(card.id);
                        }}
                      >
                        {card.title}
                      </button>
                    </td>
                    <td className="truncate px-3 py-2.5 whitespace-nowrap">
                      {card.assignee === null ? (
                        <span className="text-ink-3">Nobody</span>
                      ) : card.assignee.kind === "agent" ? (
                        <span className="inline-flex items-center gap-2">
                          {agent && <Seal agent={agent} size={20} />}
                          {card.assignee.name}
                        </span>
                      ) : card.assignee.kind === "person" ? (
                        <span className="inline-flex items-center gap-2">
                          <PersonMark personId={card.assignee.id} name={card.assignee.name} size={20} />
                          {card.assignee.name}
                        </span>
                      ) : (
                        "You"
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{agent ? <StatusPill status={cardTileMark(marks?.[card.id]) ?? statusOf(agent)} /> : <span className="text-ink-3">—</span>}</td>
                    <td className="px-3 py-2.5">
                      <span className="flex flex-wrap gap-1">
                        {card.labels.map((label) => (
                          <span key={label} className="rounded-[5px] bg-active px-1.5 py-0.5 text-[12px] text-ink-2">
                            {label}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className={`py-2.5 pr-4 pl-3 whitespace-nowrap tabular ${due.late ? "font-medium text-fail-ink" : "text-ink-2"}`}>
                      {due.text}
                      {due.late && <span className="sr-only"> (overdue)</span>}
                    </td>
                  </tr>
                );
              })}
              {page.matching > page.size && (
                <tr className="border-t border-line">
                  <td colSpan={5} className="px-3 py-1.5">
                    <KanbanPager columnName={column.name} offset={page.offset} matching={page.matching} size={page.size} onPage={(offset) => onPage(column.id, offset)} />
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
