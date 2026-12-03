import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import type { AgentView, KanbanCardView } from "@catervas/daemon";
import { AnswerCard } from "./AnswerCard";
import { store, useCatervas } from "./store";
import { cardAnswerWords, cardWaitsOnYou, isFinishedColumn } from "./waitingCards";
import { Button } from "./ui";

/**
 * A question the agent put on Waiting on you with ask_the_person, shown in the conversation it was asked from
 * as well (owner, 26 November 2026). The board's card is the one record of the question, so this reads the card
 * as it is now: answerable here while it waits on the reader, and closed in both places once it is answered.
 */
export function ChatAskedCard({ agent, groupId, cardId, shared = false }: { agent: Pick<AgentView, "id" | "name">; groupId: string; cardId: string; shared?: boolean }) {
  const { kanban, people } = useCatervas();
  const board = kanban[groupId];
  // The board holds only a page of each column, and every card still waiting on someone. An answered question can
  // be on another page, so a card the board does not hold is read on its own, again each time the board changes;
  // only a card Catervas no longer has is said to be deleted.
  const held = board?.cards.find((each) => each.id === cardId) ?? board?.waiting?.find((each) => each.id === cardId);
  const [read, setRead] = useState<KanbanCardView | null | undefined>(undefined);
  const answeredApart = Boolean(read?.ask?.answer);
  useEffect(() => {
    // An answered question changes no more, so it is not read again.
    if (!board || held || answeredApart) return;
    let current = true;
    void store.findKanbanCard(groupId, cardId).then((found) => {
      if (current) setRead(found ?? null);
    });
    return () => {
      current = false;
    };
  }, [board, held, groupId, cardId, answeredApart]);
  useEffect(() => {
    if (!board) void store.loadKanban(groupId);
  }, [board, groupId]);
  const card = held ?? read ?? undefined;
  if (!board || (!card && read === undefined)) return null;
  if (!card) {
    return <p className="text-[13px] text-ink-3">{agent.name} asked you something on Waiting on you, and that card has since been deleted.</p>;
  }
  const answer = cardAnswerWords(card);
  if (answer !== null) {
    const by = shared ? card.ask?.answer?.person?.name : undefined;
    return (
      <p className="flex items-start gap-1.5 text-[13px] text-ink-2" data-question={card.id}>
        <Check size={14} aria-hidden className="mt-0.5 shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {card.title} <span className="text-ink">{by ? `${by} answered: ${answer}` : answer}</span>
        </span>
      </p>
    );
  }
  const you = people[groupId]?.you ?? null;
  if (cardWaitsOnYou(board, card, you)) {
    return (
      <div data-question={card.id} className="pop-in">
        <AnswerCard card={card} groupId={groupId} from={agent.name} meta={["Also on Waiting on you"]} />
      </div>
    );
  }
  const column = board.columns.find((each) => each.id === card.columnId);
  if (column && isFinishedColumn(column.name)) {
    return <p className="text-[13px] text-ink-3 [overflow-wrap:anywhere]">This question was closed on the board without an answer: {card.title}</p>;
  }
  // Put to someone else in a workspace of several people: the reader sees it, and answers nothing here.
  const holder = card.assignee?.kind === "person" ? card.assignee.name : "the workspace's Owners";
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2 [overflow-wrap:anywhere]">
      <span>
        {agent.name} asked {holder} on Waiting on you: <span className="text-ink">{card.title}</span>
      </span>
      <Button dense variant="quiet" onClick={() => store.openBoardCard(groupId, card.id)}>
        Open the card
      </Button>
    </p>
  );
}
