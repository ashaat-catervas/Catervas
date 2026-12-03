import { Bot } from "lucide-react";
import { useCatervas } from "./store";

/**
 * The words shown where this Catervas does not offer agents, kept in one place so that they read the same
 * everywhere. Which parts a Catervas offers comes from the Catervas itself (`GET /api/host`).
 */
export const AGENTS_NOT_OFFERED = {
  title: "Agents are not available here yet",
  body: "Here you can share pages, spreadsheets, designs, whiteboards and the board with the people in your workspace. Agents will come to the cloud in a later version. To use agents today, install Catervas on your own computer.",
  /** Said too where this Catervas has no live connection. */
  reload: "Changes other people make appear when you reload the page.",
};

/** The notice, as a short paragraph inside a panel; `titled` opens it with the title, where the panel has none of its own. */
export function AgentsNotOfferedText({ titled = false }: { titled?: boolean }) {
  const { offers } = useCatervas();
  return (
    <>
      {titled && `${AGENTS_NOT_OFFERED.title}. `}
      {AGENTS_NOT_OFFERED.body}
      {!offers.live && ` ${AGENTS_NOT_OFFERED.reload}`}
    </>
  );
}

/** The notice as the main page, where agents would otherwise be listed or made. */
export function AgentsNotOffered() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-3 px-6 py-16">
      <Bot size={22} aria-hidden className="text-ink-3" />
      <h1 className="text-[20px] leading-7 font-semibold tracking-tight">{AGENTS_NOT_OFFERED.title}</h1>
      <p className="text-[14px] text-pretty text-ink-2">
        <AgentsNotOfferedText />
      </p>
    </div>
  );
}
