import { WorkspaceProgram, programFor, useWorkspaceProgram } from "./WorkspaceProgram";
import { Check, ChevronRight, ListChecks, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import type { FirstUseChoice, HarnessView } from "@catervas/daemon";
import {
  CHOICES,
  checklistShown,
  choiceForWords,
  choiceOf,
  newlyDone,
  offerSuggestion,
  stepsFor,
  type Step,
  type StepAction,
} from "./firstUse";
import { store, useCatervas } from "./store";
import { Button, FIELD, LogoLockup } from "./ui";
import { openDirectory } from "./Directory";
import { suggestedWhere } from "./where";

/**
 * The question asked the first time someone opens Catervas: what they want it
 * to help with first. The answer picks a checklist. Words typed instead of a
 * choice pick the closest checklist, and Catervas keeps them on this computer,
 * where Settings shows them and lets the person change or remove them.
 */
export function FirstUseQuestion({ again = false }: { again?: boolean }) {
  const [words, setWords] = useState("");
  const [guess, setGuess] = useState<FirstUseChoice | null>(null);
  const wordsId = useId();

  function choose(use: FirstUseChoice, own: string | null = null) {
    void store.changeFirstUse({ use, words: own, asked: true, hidden: false });
    store.showPage("home");
  }

  return (
    <main className="fade-in flex h-full flex-col items-center overflow-y-auto px-4 py-[8vh] md:px-6">
      <div className="stagger w-full max-w-2xl">
        {!again && <LogoLockup size={48} className="mb-10" arrive />}
        <h1 className="text-[28px] leading-tight font-bold text-balance md:text-[34px]">
          What would you like Catervas to help with first?
        </h1>
        <p className="mt-3 max-w-[36rem] text-[15px] leading-relaxed text-ink-2">
          Pick the closest one. Catervas then gives you a short checklist that takes you to your first finished piece
          of work. You can change your answer later in Settings.
        </p>

        <ul className="mt-7 grid gap-2 sm:grid-cols-2">
          {CHOICES.map((choice) => (
            <li key={choice.id}>
              <button
                type="button"
                onClick={() => choose(choice.id)}
                className={`flex h-full w-full items-start gap-3 rounded-lg border bg-raised px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus ${
                  guess === choice.id ? "border-line-strong" : "border-line-mid"
                }`}
              >
                <span aria-hidden className="text-[20px] leading-6">
                  {choice.emoji}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold">{choice.title}</span>
                  <span className="mt-0.5 block text-[13px] text-pretty text-ink-2">{choice.line}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        <form
          className="mt-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (words.trim()) setGuess(choiceForWords(words));
          }}
        >
          <label htmlFor={wordsId} className="block text-[13px] font-medium">
            Or say it in your own words
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id={wordsId}
              className={`${FIELD} min-w-0 flex-1`}
              value={words}
              maxLength={300}
              placeholder="For example: help me answer customer emails faster"
              onChange={(event) => {
                setWords(event.target.value);
                setGuess(null);
              }}
            />
            <Button type="submit" disabled={words.trim() === ""}>
              Continue
            </Button>
          </div>
          <p className="mt-1 text-[12px] text-ink-3">
            Catervas keeps your words on this computer, to remember what you want it for. They are never sent anywhere,
            and you can change or remove them in Settings.
          </p>
        </form>

        {guess && (
          <div role="status" className="pop-in mt-4 rounded-lg border border-line-mid bg-sunken px-4 py-3">
            <p className="text-[13px]">
              We picked the checklist for <b className="font-semibold">{choiceOf(guess).title}</b>. Not
              right? Choose another above.
            </p>
            <div className="mt-2.5 flex gap-2">
              <Button variant="primary" onClick={() => choose(guess, words.trim())}>
                Use this checklist
              </Button>
            </div>
          </div>
        )}

        <div className="mt-8 flex items-center gap-1">
          {again ? (
            <Button variant="quiet" onClick={() => store.askFirstUse(false)}>
              Cancel
            </Button>
          ) : (
            <Button
              variant="quiet"
              onClick={() => {
                void store.changeFirstUse({ use: null, asked: true });
                store.showPage("home");
              }}
            >
              Skip for now
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}

/**
 * Watches for checklist steps that have happened and records them, so that
 * they stay ticked. It runs on every page, because a step such as opening the
 * page an agent wrote happens away from the checklist.
 */
export function useFirstUseTicks(): void {
  const state = useCatervas();
  const { firstUse } = state;
  const opened = state.page === "item" ? (state.selectedItem?.itemId ?? null) : null;
  const steps = useMemo(
    () =>
      checklistShown(firstUse)
        ? stepsFor(firstUse.use, {
            agents: state.agents,
            groups: state.groups,
            jobStatuses: state.jobStatuses,
            firstUse,
          })
        : [],
    [firstUse, state.agents, state.groups, state.jobStatuses],
  );
  const fresh = firstUse ? newlyDone(steps, firstUse) : [];
  // Opening the page an agent wrote is seen here, wherever the person opened it from.
  const openStep = steps.find((step) => step.id === "open-page");
  const pageButton = openStep?.button?.action;
  if (
    openStep &&
    !openStep.done &&
    pageButton?.kind === "open-page" &&
    opened === pageButton.itemId &&
    firstUse?.ticks["open-page"] === undefined
  ) {
    fresh.push("open-page");
  }
  // Opening Waiting on you, from the rail or the checklist, ticks the step that shows where it is.
  if (
    state.page === "waiting" &&
    steps.some((step) => step.id === "waiting-on-you" && !step.done) &&
    firstUse?.ticks["waiting-on-you"] === undefined
  ) {
    fresh.push("waiting-on-you");
  }
  const key = fresh.join(" ");
  useEffect(() => {
    if (key) void store.changeFirstUse({ ticked: key.split(" ") });
  }, [key]);
}

/** Which agent programs a new agent can run on here. */
function usable(harnesses: HarnessView[]): HarnessView[] {
  return harnesses.filter((harness) => harness.installed && harness.supported);
}

/**
 * The checklist for the use the person chose, at the top of Home and of the
 * welcome screen. Each step ticks itself when it has really happened; the
 * person never ticks a box by hand. It can be hidden at any time.
 */
export function Checklist() {
  const state = useCatervas();
  const { firstUse } = state;
  if (!checklistShown(firstUse)) return null;
  const steps = stepsFor(firstUse.use, {
    agents: state.agents,
    groups: state.groups,
    jobStatuses: state.jobStatuses,
    firstUse,
  });
  const done = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done) ?? null;
  const choice = choiceOf(firstUse.use);

  return (
    <section aria-labelledby="first-steps" className="panel pop-in overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3">
        <ListChecks size={16} aria-hidden className="text-ink-3" />
        <div className="min-w-0 flex-1">
          <h2 id="first-steps" className="text-[14px] font-semibold">
            First steps · {done} of {steps.length}
          </h2>
          <p className="text-[12px] text-ink-3">
            {choice.emoji} {choice.title}.{" "}
            <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => store.askFirstUse(true)}>
              Choose another
            </button>
          </p>
        </div>
        <Button
          variant="quiet"
          dense
          icon={<X size={14} aria-hidden />}
          onClick={() => void store.changeFirstUse({ hidden: true })}
        >
          Hide the checklist
        </Button>
      </header>
      <div
        className="h-1 bg-sunken"
        role="progressbar"
        aria-label="Steps done"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={done}
      >
        <div className="h-full bg-run transition-[width] duration-500" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>

      {next === null ? (
        <div className="px-4 py-4">
          <p className="text-[14px] font-semibold">That's your first piece of work done.</p>
          <p className="mt-1 max-w-prose text-[13px] text-ink-2">
            Some ideas for what to try next: give the agent a standing instruction in its Settings, or ask it to put a
            piece of work on the workspace's Board, on the dark bar on the left. To start another piece of work in its
            own room, with an agent of its own, make a new workspace from the switcher at the top left.
          </p>
          <Button className="mt-3" onClick={() => void store.changeFirstUse({ hidden: true })}>
            Close the checklist
          </Button>
        </div>
      ) : (
        <ol className="divide-y divide-line">
          {steps.map((step, index) => (
            <StepRow key={step.id} step={step} number={index + 1} current={step === next} />
          ))}
        </ol>
      )}
    </section>
  );
}

function StepRow({ step, number, current }: { step: Step; number: number; current: boolean }) {
  return (
    <li className={`flex items-start gap-3 px-4 py-3 ${current ? "bg-raised" : ""}`}>
      <span
        aria-hidden
        className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
          step.done ? "bg-run text-canvas" : current ? "border border-ink text-ink" : "border border-line-strong text-ink-3"
        }`}
      >
        {step.done ? <Check size={12} strokeWidth={3} /> : number}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-[13px] font-medium ${step.done ? "text-ink-3 line-through decoration-ink-3/50" : ""}`}>
          <span className="sr-only">{step.done ? "Done: " : "To do: "}</span>
          {step.title}
        </p>
        {!step.done && <p className="mt-0.5 max-w-prose text-[12px] text-pretty text-ink-2">{step.explain}</p>}
        {current && step.button && <StepButton action={step.button.action} label={step.button.label} />}
      </div>
    </li>
  );
}

/** The button that takes the person to where the step is done, or does it right here when it is small. */
function StepButton({ action, label }: { action: StepAction; label: string }) {
  const { harnesses, containers } = useCatervas();
  const [name, setName] = useState(action.kind === "make-workspace" ? action.name : "");
  const [workspaceProgram, setWorkspaceProgram] = useWorkspaceProgram();
  const programs = usable(harnesses);
  const [program, setProgram] = useState(programs[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const nameId = useId();

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  }

  switch (action.kind) {
    case "make-workspace":
      return (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            // The person comes back to the checklist, where the next step is waiting.
            if (name.trim())
              void run(() =>
                store.createGroup(name.trim(), programFor(workspaceProgram).withAgent, programFor(workspaceProgram).program).then((made) => {
                  // The new workspace's Home holds the checklist, so the next step is in sight.
                  const groupId = store.snapshot().selectedGroupId;
                  if (made && groupId) store.showGroup(groupId, "overview");
                  else store.showPage("home");
                }),
              );
          }}
        >
          <label htmlFor={nameId} className="sr-only">
            The workspace's name
          </label>
          <input id={nameId} className={`${FIELD} w-56 max-w-full`} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
          <WorkspaceProgram value={workspaceProgram} onChange={setWorkspaceProgram} />
          <Button type="submit" variant="primary" disabled={busy || name.trim() === ""} aria-busy={busy}>
            Make the workspace
          </Button>
        </form>
      );
    case "add-agent": {
      const where = suggestedWhere(containers && (programs.find((each) => each.id === program)?.container ?? false), store.lastWhere);
      if (programs.length === 0) {
        return (
          <p className="mt-2 text-[12px] text-ink-2">
            No agent program was found on this computer yet. Install one, such as Claude Code, then come back here.
          </p>
        );
      }
      return (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run(() =>
              store
                .createAgent(
                  program,
                  where,
                  false,
                  action.groupId,
                  name.trim() || undefined,
                )
                .then(() => store.showGroup(action.groupId, "overview")),
            );
          }}
        >
          <label className="block text-[12px]">
            <span className="block text-ink-2">Its name (you can leave this empty)</span>
            <input className={`${FIELD} mt-1 w-48 max-w-full`} value={name} maxLength={40} placeholder="For example: Ada" onChange={(event) => setName(event.target.value)} />
          </label>
          {programs.length > 1 && (
            <label className="block text-[12px]">
              <span className="block text-ink-2">The AI it thinks with</span>
              <select className={`${FIELD} mt-1`} value={program} onChange={(event) => setProgram(event.target.value)}>
                {programs.map((harness) => (
                  <option key={harness.id} value={harness.id}>
                    {harness.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>
            {busy ? "Adding…" : label}
          </Button>
          <p className="w-full text-[12px] text-ink-3">
            {where === "docker"
              ? "It runs in a container of its own, as Catervas recommends."
              : "It runs on this computer, so it is not separated from your files or your other agents. Start Docker to give it a container of its own instead."}
          </p>
        </form>
      );
    }
    default:
      return (
        <Button className="mt-2" variant="primary" icon={<ChevronRight size={14} aria-hidden />} onClick={() => go(action)}>
          {label}
        </Button>
      );
  }
}

/** Take the person to where a step is done. */
function go(action: StepAction): void {
  switch (action.kind) {
    case "sign-in":
      store.openSettings(action.agentId, "harness");
      return;
    case "chat":
      if (action.suggestion) offerSuggestion(action.agentId, action.suggestion);
      void store.selectAgent(action.agentId);
      return;
    case "open-page":
      store.showItem(action.groupId, action.itemId);
      return;
    case "library":
      openDirectory();
      return;
    case "workspace":
      store.showGroup(action.groupId, action.tab);
      return;
    case "agent-access":
      store.openSettings(action.agentId, "access");
      return;
    case "waiting":
      store.showPage("waiting");
      return;
    case "make-workspace":
    case "add-agent":
      return;
  }
}

/** A row at the foot of the sidebar that keeps the checklist in sight from every page. */
export function FirstStepsRow({ className, onOpen }: { className: string; onOpen: () => void }) {
  const state = useCatervas();
  const { firstUse } = state;
  if (!checklistShown(firstUse)) return null;
  const steps = stepsFor(firstUse.use, {
    agents: state.agents,
    groups: state.groups,
    jobStatuses: state.jobStatuses,
    firstUse,
  });
  const done = steps.filter((step) => step.done).length;
  return (
    <button type="button" className={className} onClick={onOpen}>
      <ListChecks size={16} aria-hidden />
      <span className="flex-1">First steps</span>
      <span className="text-[12px] text-ink-3">
        {done} of {steps.length}
      </span>
    </button>
  );
}

/** After "Skip for now": one quiet line that offers the question again, until the first agent exists. */
export function FirstUseInvite() {
  const { firstUse, agents } = useCatervas();
  if (!firstUse || !firstUse.asked || firstUse.use !== null || agents.length > 0) return null;
  return (
    <p className="text-[13px] text-ink-2">
      Want a checklist to get started?{" "}
      <button type="button" className="font-medium text-ink underline underline-offset-2" onClick={() => store.askFirstUse(true)}>
        Answer one question
      </button>
    </p>
  );
}
