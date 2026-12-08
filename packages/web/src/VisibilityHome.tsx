import { ArrowUp, Bot, CalendarClock, Lightbulb, Radar, Settings2 } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import type { AgentView } from "@catervas/daemon";
import { VisibilitySymbol } from "./placeSymbols";
import { store } from "./store";
import { Button, Seal } from "./ui";
import { sleepsWhenIdle } from "./wake";
import { useFixes, type Fix } from "./VisibilityFixes";
import { useDrafts } from "./VisibilityDrafts";

/*
 * The top of Visibility's dashboard (owner, 7 December 2026): a message box to the workspace's own agent, which has
 * Visibility's tools, so that the person asks for search and AI work in plain words. It looks like Visibility and not
 * like Home: Google's four colours wash behind it, its symbol leads, and the suggestions under the box come from the
 * workspace's own numbers and fixes. A message opens a new conversation with the agent, as Home's box does.
 */

/** The agent that Visibility's box writes to: the oldest agent of the workspace that the person talks to. */
export function visibilityAgent(members: AgentView[]): AgentView | null {
  return members.find((agent) => !agent.jobsOnly) ?? null;
}

/** The message the agent receives: the person's words, then a line that says where they came from. */
export function visibilityMessage(text: string): string {
  return `${text}\n\n(Sent from Visibility. Read the numbers with read_visibility first, and use the Visibility tools.)`;
}

/** A suggestion under the box: words shown on the chip, and the message it puts in the box. */
export interface Suggestion {
  label: string;
  message: string;
  icon: "fix" | "ai" | "job" | "settings";
}

/**
 * The suggestions under the box, from the workspace's numbers: the best open fix first, then a check of AI answers
 * (or a word on OpenRouter where it is missing), a daily or weekly job, and the brand when it is not described.
 */
export function suggestionsFor(input: { fixes: Fix[]; openRouter: boolean | null; brand: boolean; googleSites: number }): Suggestion[] {
  const out: Suggestion[] = [];
  const open = input.fixes.filter((fix) => fix.kind !== "link-chance" && (fix.state === "new" || fix.state === "drafted"));
  const first = open[0];
  if (first) out.push({ label: `Fix: ${first.title}`, message: `Work on this fix from Visibility: ${first.title}. ${first.why} Tell me what you will change, then do it.`, icon: "fix" });
  if (!input.brand) out.push({ label: "Describe our brand and competitors", message: "Describe our brand in Visibility: its names, its competitors and words to exclude. Use the workspace's pages and our site.", icon: "settings" });
  if (input.openRouter === true) {
    out.push({ label: "Check if AI assistants name us", message: "Test now whether ChatGPT, Gemini, Claude and Perplexity name us for our buyer questions, then tell me why they pick competitors.", icon: "ai" });
  } else if (input.openRouter === false) {
    out.push({ label: "Improve our Google results", message: "Improve our site's Google results: read the searches close to the first page and the pages Google leaves out, and fix the best ones first.", icon: "ai" });
  }
  out.push({ label: "Set up a weekly SEO and AEO job", message: "Set up a weekly job that improves our search and AI visibility, with the steps you think matter most for us.", icon: "job" });
  if (input.googleSites > 0 && open.length === 0) out.push({ label: "Explain this week's numbers", message: "Explain this week's numbers in Visibility, and say what to do next.", icon: "fix" });
  return out.slice(0, 4);
}

const ICON: Record<Suggestion["icon"], ReactNode> = {
  fix: <Lightbulb size={14} aria-hidden />,
  ai: <Radar size={14} aria-hidden />,
  job: <CalendarClock size={14} aria-hidden />,
  settings: <Settings2 size={14} aria-hidden />,
};

/** Google's four colours, faint, behind the top of Visibility, so that it never looks like Home. */
const WASH =
  "radial-gradient(60% 90% at 0% 0%, rgba(66,133,244,0.14), transparent 60%), radial-gradient(50% 80% at 100% 0%, rgba(234,67,53,0.10), transparent 60%), radial-gradient(50% 90% at 100% 100%, rgba(52,168,83,0.12), transparent 60%), radial-gradient(45% 80% at 0% 100%, rgba(251,188,5,0.12), transparent 60%)";

/** The ring around the box, in Google's four colours. */
const RING = "linear-gradient(120deg, #4285f4, #ea4335 35%, #fbbc05 65%, #34a853)";

export function VisibilityHero({
  members,
  base,
  stamp,
  brandName,
  workspaceName,
  openRouter,
  googleSites,
  onSettings,
  onProblem,
}: {
  members: AgentView[];
  base: string;
  stamp: unknown;
  brandName: string | null;
  workspaceName: string;
  /** Whether the workspace's own OpenRouter is connected; null where Visibility cannot ask AI assistants. */
  openRouter: boolean | null;
  googleSites: number;
  onSettings: () => void;
  onProblem: (words: string) => void;
}) {
  const agent = visibilityAgent(members);
  const [fixes] = useFixes(base, stamp, onProblem);
  const [drafts] = useDrafts(base, stamp, onProblem);
  // Where posts go by hand, nothing is published by anyone, so the line leaves publishing out.
  const autoPublish = drafts && drafts.publishing.way !== null ? drafts.autoPublish.on : null;
  const [text, setText] = useState("");
  const [sending, setSending] = useState<null | "starting" | "sending">(null);
  const [problem, setProblem] = useState<string | null>(null);
  const boxId = useId();
  const name = brandName ?? workspaceName;

  const suggestions = suggestionsFor({ fixes: fixes ?? [], openRouter, brand: brandName !== null, googleSites });
  const canSend = agent !== null && text.trim() !== "" && sending === null;

  async function send() {
    if (!agent || !canSend) return;
    setProblem(null);
    setSending("sending");
    const failed = await store.promptFromHome(agent.id, visibilityMessage(text.trim()), () => setSending("starting"));
    setSending(null);
    if (failed === null) setText("");
    else setProblem(failed);
  }

  return (
    <section aria-label="Ask your agent about search and AI visibility" className="relative overflow-hidden rounded-2xl border border-line px-4 pt-6 pb-5 md:px-8 md:pt-8" style={{ backgroundImage: WASH }}>
      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1 text-[11px] font-medium tracking-[0.08em] text-ink-2 uppercase">
          <VisibilitySymbol size={16} />
          Visibility · SEO and AEO
        </span>
        <h2 className="mt-4 text-[22px] leading-tight font-semibold tracking-tight text-balance text-ink md:text-[28px]">How do people find {name}?</h2>
        <p className="mt-1.5 max-w-xl text-[14px] text-ink-2">
          {agent ? `Ask ${agent.name} to improve your place in Google and in AI answers. ${agent.name} reads these numbers and can change the settings, write posts and set up daily or weekly jobs.` : "Add an agent to this workspace to ask it about your search and AI visibility."}
        </p>
      </div>
      {agent && (
        <div className="mx-auto mt-5 max-w-3xl">
          <div className="rounded-[1.1rem] p-[1.5px] shadow-xs" style={{ backgroundImage: RING }}>
            <form
              aria-label="Write to the agent about visibility"
              className="rounded-2xl bg-surface px-4 pt-3.5 pb-2.5"
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              <label htmlFor={boxId} className="sr-only">
                Message to {agent.name}
              </label>
              <textarea
                id={boxId}
                rows={2}
                value={text}
                maxLength={20000}
                disabled={sending !== null}
                placeholder={`Ask ${agent.name} to improve your search and AI visibility…`}
                className="bare block max-h-60 min-h-14 w-full resize-none bg-transparent text-[16px] leading-6 outline-none placeholder:text-ink-3 [field-sizing:content]"
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void send();
                  }
                }}
              />
              <div className="mt-1 flex items-center gap-2">
                <span className="inline-flex h-8 items-center gap-2 rounded-lg pl-0.5 text-[13px] font-medium text-ink-2">
                  <Seal agent={agent} size={20} />
                  <span className="max-w-48 truncate">{agent.name}</span>
                </span>
                <p role="status" className="min-w-0 flex-1 truncate text-left text-[12px] text-ink-3">
                  {sending === "starting"
                    ? `Starting ${agent.name}…`
                    : sending === "sending"
                      ? "Sending…"
                      : problem === null && agent.state !== "running"
                        ? sleepsWhenIdle(agent)
                          ? `${agent.name} is asleep. Your message wakes it.`
                          : `${agent.name} is stopped. Sending starts it.`
                        : ""}
                </p>
                <Button type="submit" variant="primary" iconOnly aria-label={`Send to ${agent.name}`} title="Send the message" disabled={!canSend}>
                  <ArrowUp size={16} aria-hidden />
                </Button>
              </div>
              {problem && (
                <p role="alert" className="mt-1 text-left text-[12px] text-fail-ink">
                  {problem}
                </p>
              )}
            </form>
          </div>
          {suggestions.length > 0 && (
            <ul aria-label="Suggestions" className="mt-3 flex flex-wrap justify-center gap-1.5">
              {suggestions.map((each) => (
                <li key={each.label}>
                  <button
                    type="button"
                    disabled={sending !== null}
                    className="inline-flex max-w-[22rem] items-center gap-1.5 rounded-full border border-line bg-surface/85 px-3 py-1.5 text-[12.5px] text-ink-2 hover:border-line-mid hover:text-ink"
                    title={each.message}
                    onClick={() => setText(each.message)}
                  >
                    {ICON[each.icon]}
                    <span className="truncate">{each.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 text-[12px] text-ink-3">
            <Bot size={13} aria-hidden />
            <span>
              {agent.name} can change the brand, questions, AI models and times, and set up daily or weekly jobs.
              {autoPublish === null ? "" : autoPublish ? " It publishes posts without approval." : " You publish each post yourself."}
            </span>
            <button type="button" className="font-medium text-[var(--color-focus)] underline-offset-2 hover:underline" onClick={onSettings}>
              Settings
            </button>
          </p>
        </div>
      )}
    </section>
  );
}
