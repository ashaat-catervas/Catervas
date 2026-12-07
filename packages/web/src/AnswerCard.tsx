import { useState } from "react";
import type { KanbanCardView } from "@catervas/daemon";
import { Markdown } from "./Markdown";
import { store, useCatervas } from "./store";
import { itemsOf } from "./workspaceItems";
import { Button } from "./ui";

/** What a card on Waiting on you asks for, in the short words above its question. */
export function askLabel(card: Pick<KanbanCardView, "ask">): string {
  switch (card.ask?.kind) {
    case "text":
      return "Question";
    case "choice":
      return card.ask.multiple ? "Pick one or more" : "Decision";
    case "yes-no":
      return "Yes or no";
    case "action":
      return "Something to do";
    default:
      return "Card";
  }
}

/**
 * The pages a question's details name between double square brackets, such as [[Launch plan]], and the details
 * with each such name shown in bold instead of in brackets. Each name is the page's name or its path; the last part
 * of a path is the page's own name.
 */
export function linkedPages(details: string): { text: string; names: string[] } {
  const names: string[] = [];
  const text = details.replace(/\[\[([^\[\]\n]{1,200})\]\]/g, (_, name: string) => {
    const own = name.split("/").pop()!.trim();
    if (!names.includes(own)) names.push(own);
    return `**${own}**`;
  });
  return { text, names };
}

/**
 * What to tell the reader when the agent that asked, or made the card, has left the workspace: who hears their
 * answer instead, the workspace's agent or another agent, or that no agent is left to hear it. Null otherwise.
 */
export function whoHears(card: Pick<KanbanCardView, "ask" | "createdBy" | "answerGoesTo">): string | null {
  const agentMade = card.ask?.askedBy != null || (card.createdBy !== null && !/^owner$/i.test(card.createdBy));
  if (!agentMade) return null;
  const goes = card.answerGoesTo;
  if (goes && (goes.because === "asked" || goes.because === "made")) return null;
  const gone = card.ask?.askedBy?.name ?? card.createdBy ?? "The agent that made this card";
  if (!goes) return `${gone} is no longer in this workspace and no other agent is, so your answer is kept on the card and nobody is told.`;
  return `${gone} is no longer in this workspace, so your answer goes to ${goes.name}.`;
}

/**
 * One thing waiting on the person, as a card they answer where it is: the question, what the agent wrote with
 * it, and the way to answer that the question asks for. A box for their own words; a button for each choice, or
 * tick boxes when several may be picked; Yes and No; or a button to say a task is done. An ordinary card given
 * to them has a box for a reply and a button to mark it done. Every question also has a box for the person's own
 * words (owner, 7 December 2026). Sent alone, they are the whole answer in place of the choices, or a reply that
 * leaves an "action" card open. Sent with a choice or the button, they go with it as a note.
 */
export function AnswerCard({
  card,
  groupId,
  from,
  meta,
}: {
  card: KanbanCardView;
  groupId: string;
  /** Who gave or asked it, in words for the reader, or null. */
  from: string | null;
  /** The small facts under the question, such as the column and the due day. */
  meta: string[];
}) {
  const ask = card.ask && card.ask.kind !== "none" ? card.ask : null;
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [replied, setReplied] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const field = `answer-${card.id}`;
  const group = useCatervas().groups.find((each) => each.id === groupId);
  const { text: details, names } = linkedPages(card.description);
  const items = group ? (itemsOf(group) ?? []) : [];
  const pages = names.flatMap((name) => {
    const found = items.find((item) => item.name.toLowerCase() === name.toLowerCase());
    return found ? [found] : [];
  });
  const long = card.description.length > 400;
  const notice = whoHears(card);

  const send = async (answer: { choices?: string[]; text?: string }, done: string) => {
    setBusy(true);
    const result = await store.answerKanbanCard(groupId, card.id, answer);
    setBusy(false);
    if (result) setSent(done);
  };
  const reply = async () => {
    setBusy(true);
    const result = await store.commentOnKanbanCard(groupId, card.id, text.trim());
    setBusy(false);
    if (result) {
      setText("");
      const until = ask?.kind === "action" ? `you press “${ask.button ?? "Done"}”` : "you mark it done";
      setReplied(card.answerGoesTo ? `Your reply was sent to ${card.answerGoesTo.name}. The card stays here until ${until}.` : "Your reply is kept on the card.");
    }
  };
  const note = text.trim();
  // Choice and yes-or-no questions take the person's own words as the whole answer too.
  const ownAnswer = ask?.kind === "choice" || ask?.kind === "yes-no";
  const multiple = ask?.kind === "choice" && ask.multiple;
  // The answers pressed at once: one choice, yes or no, or a task's button.
  const firstRow = ask?.kind === "yes-no" || ask?.kind === "action" || (ask?.kind === "choice" && !ask.multiple);

  return (
    <article className="panel px-4 py-3.5 text-[13px]" aria-labelledby={`${field}-title`}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-3">
        <span className="rounded-full bg-wait-soft px-2 py-0.5 font-medium text-wait-ink">{askLabel(card)}</span>
        {from && <span>{ask ? `${from} asks you` : `From ${from}`}</span>}
        {meta.map((each) => (
          <span key={each}>· {each}</span>
        ))}
      </p>
      <h3 id={`${field}-title`} className="mt-2 text-[14px] font-semibold text-pretty text-ink [overflow-wrap:anywhere]">
        {card.title}
      </h3>
      {card.description.trim() !== "" && (
        <div className={`relative mt-1.5 text-ink-2 ${long && !open ? "max-h-32 overflow-hidden" : ""}`}>
          <Markdown text={details} />
          {long && !open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface" />}
        </div>
      )}
      {long && (
        <button type="button" className="mt-1 text-[12px] font-medium text-ink-2 underline-offset-2 hover:underline" onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Show all of it"}
        </button>
      )}

      {pages.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1.5">
          {pages.map((page) => (
            <Button key={page.id} dense variant="quiet" onClick={() => store.showItem(groupId, page.id)}>
              Open “{page.name}”
            </Button>
          ))}
        </p>
      )}

      {sent !== null ? (
        <p role="status" className="mt-3 rounded-md bg-sunken px-3 py-2 text-ink-2">
          {sent}
        </p>
      ) : (
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy) return;
            if (ask?.kind === "text" && note !== "") void send({ text: note }, "Your answer was sent.");
            else if (ask?.kind === "choice" && ask.multiple && picked.length > 0) void send({ choices: picked, text: note }, "Your answer was sent.");
            else if (ownAnswer && note !== "") void send({ text: note }, "Your own answer was sent.");
          }}
        >
          {ask?.kind === "choice" && ask.multiple && (
            <fieldset className="space-y-1.5">
              <legend className="sr-only">Your choices</legend>
              {ask.choices.map((choice) => (
                <label key={choice} className="flex items-start gap-2 rounded-md border border-line px-3 py-2 hover:bg-sunken">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={picked.includes(choice)}
                    onChange={(event) => setPicked(event.target.checked ? [...picked, choice] : picked.filter((each) => each !== choice))}
                  />
                  <span className="[overflow-wrap:anywhere]">{choice}</span>
                </label>
              ))}
            </fieldset>
          )}

          {/* Choices and a task's button come first; the box for the person's own words is the other way, under them. */}
          {firstRow && (
            <div className="flex flex-wrap items-center gap-2">
              {ask?.kind === "choice" &&
                ask.choices.map((choice) => (
                  <Button
                    key={choice}
                    className="h-auto min-h-8 max-w-full py-1.5 text-left whitespace-normal"
                    disabled={busy}
                    onClick={() => void send({ choices: [choice], text: note }, `You chose “${choice}”.`)}
                  >
                    {choice}
                  </Button>
                ))}
              {ask?.kind === "yes-no" && (
                <>
                  <Button variant="primary" disabled={busy} onClick={() => void send({ choices: ["Yes"], text: note }, "You answered yes.")}>
                    Yes
                  </Button>
                  <Button disabled={busy} onClick={() => void send({ choices: ["No"], text: note }, "You answered no.")}>
                    No
                  </Button>
                </>
              )}
              {ask?.kind === "action" && (
                <Button variant="primary" disabled={busy} onClick={() => void send({ text: note }, "Marked as done. The agent has been told.")}>
                  {ask.button ?? "Done"}
                </Button>
              )}
            </div>
          )}

          {replied && (
            <p role="status" className="rounded-md bg-sunken px-3 py-2 text-ink-2">
              {replied}
            </p>
          )}
          <label htmlFor={field} className={`block text-[12px] text-ink-2 ${firstRow || multiple ? "pt-1" : ""}`}>
            {boxLabel(ask?.kind ?? "none")}
          </label>
          <textarea
            id={field}
            rows={ask === null || ask.kind === "text" ? 3 : 2}
            className={`field w-full resize-y py-2 leading-relaxed ${ask === null || ask.kind === "text" ? "min-h-20" : "min-h-12"}`}
            value={text}
            maxLength={10_000}
            placeholder={boxHint(ask?.kind ?? "none")}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              // Ctrl+Enter or Cmd+Enter sends what is written, as the form's own send button does.
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          {ask !== null && note !== "" && <p className="text-[12px] text-ink-3">{bothWords(ask)}</p>}

          {notice && <p className="text-[12px] text-ink-3">{notice}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {(ask?.kind === "text" || multiple) && (
              <Button variant="primary" type="submit" disabled={busy || (note === "" && !(multiple && picked.length > 0))}>
                Send answer
              </Button>
            )}
            {(ask?.kind === "yes-no" || (ask?.kind === "choice" && !ask.multiple)) && (
              <Button type="submit" disabled={busy || note === ""}>
                Send my answer
              </Button>
            )}
            {ask?.kind === "action" && (
              <Button disabled={busy || note === ""} onClick={() => void reply()}>
                Send reply
              </Button>
            )}
            {ask === null && (
              <>
                <Button variant="primary" disabled={busy} onClick={() => void send({ text: note }, "Marked as done.")}>
                  Mark as done
                </Button>
                <Button disabled={busy || note === ""} onClick={() => void reply()}>
                  Send reply
                </Button>
              </>
            )}
            <Button variant="quiet" className="ml-auto" onClick={() => store.openBoardCard(groupId, card.id)}>
              Open the card{card.commentCount > 0 ? ` (${card.commentCount} ${card.commentCount === 1 ? "comment" : "comments"})` : ""}
            </Button>
          </div>
        </form>
      )}
    </article>
  );
}

type AskKind = NonNullable<KanbanCardView["ask"]>["kind"];

/** The words above the box for the person's own words, for each kind of question. */
export function boxLabel(kind: AskKind): string {
  if (kind === "none") return "Reply";
  if (kind === "text") return "Your answer";
  if (kind === "action") return "Or write a reply";
  return "Or write your own answer";
}

/** The grey words inside the empty box, or none. */
export function boxHint(kind: AskKind): string | undefined {
  if (kind === "none") return "Write a reply for the agent, or a note as you mark it done.";
  if (kind === "action") return "Write a reply for the agent, or a note as you press the button.";
  if (kind === "choice" || kind === "yes-no") return "Write your answer in your own words.";
  return undefined;
}

/**
 * Once the person has written something on a question with choices or a button: what each way to send does with
 * their words. None for a question that asks only for words.
 */
export function bothWords(ask: Pick<NonNullable<KanbanCardView["ask"]>, "kind" | "multiple" | "button">): string | null {
  if (ask.kind === "action") return `“Send reply” sends only your words, and the card stays open. “${ask.button ?? "Done"}” sends your words with it as a note.`;
  if (ask.kind === "choice" && ask.multiple) return "“Send answer” sends your words with the choices you ticked, or alone as your answer.";
  if (ask.kind === "choice" || ask.kind === "yes-no") return "“Send my answer” sends only your words. If you press a choice instead, your words go with it as a note.";
  return null;
}
