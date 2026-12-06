import { WorkspaceProgram, programFor, useWorkspaceProgram } from "./WorkspaceProgram";
import { Check, ChevronRight, ListChecks, X } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import type { FirstUseChoice, HarnessView } from "@catervas/daemon";
import { PROJECT_SYMBOLS } from "./projectSymbols";
import {
  CHOICES,
  checklistShown,
  choiceOf,
  type Choice,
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
 * The question asked the first time someone opens Catervas (owner, 6 December 2026): the name of their first project,
 * then its kind. Answering makes the project's workspace, with its agent where the host makes one, and the kind picks
 * the checklist on the workspace's Home. Both parts sit on one screen, so the browser's Back button never leaves a
 * half-answered question. Asked again from Settings or the checklist, once a workspace exists, only the kind is asked.
 * For "Something else" the person may describe the project in their own words; Catervas keeps them, and Settings
 * shows them and lets the person change or remove them.
 */
export function FirstUseQuestion({ again = false }: { again?: boolean }) {
  const { groups, firstUse } = useCatervas();
  // A workspace is made here only while there is none: a second project is made from the switcher, as every later one is.
  const needsName = groups.length === 0;
  const [name, setName] = useState("");
  const [kind, setKind] = useState<FirstUseChoice | null>(again ? (firstUse?.use ?? null) : null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [workspaceProgram, setWorkspaceProgram] = useWorkspaceProgram();
  const nameId = useId();
  const wordsId = useId();
  const ready = kind !== null && (!needsName || name.trim() !== "");

  async function answer() {
    if (!ready || busy) return;
    setBusy(true);
    try {
      // The kind is saved before the workspace is made, so the workspace's Home opens with its checklist. The
      // question counts as answered only once the workspace exists, so a refused name keeps the person here.
      const own = kind === "other" ? words.trim() : "";
      await store.changeFirstUse({ use: kind, ...(own && { words: own }), hidden: false });
      if (needsName) {
        const { withAgent, program } = programFor(workspaceProgram);
        if (!(await store.createGroup(name.trim(), withAgent, program))) return;
      }
      await store.changeFirstUse({ asked: true });
      const groupId = store.snapshot().selectedGroupId;
      if (needsName && groupId) store.showGroup(groupId, "overview");
      else store.showPage("home");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="fade-in flex h-full flex-col items-center overflow-y-auto px-4 py-[7vh] md:px-6">
      <form
        className="stagger w-full max-w-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          void answer();
        }}
      >
        {!again && <LogoLockup size={48} className="mb-10" arrive />}
        <h1 className="text-[28px] leading-tight font-bold text-balance md:text-[34px]">
          {needsName ? "Set up your first project" : "What kind of project is it?"}
        </h1>
        <p className="mt-3 max-w-[36rem] text-[15px] leading-relaxed text-ink-2">
          {needsName
            ? "Every project gets its own workspace and its own agent. Nothing from one project reaches another, so give each product or client a project of its own."
            : "Catervas gives you a short checklist for this kind of project, which takes you to your first finished piece of work."}
        </p>

        {needsName && (
          <section className="mt-8" aria-labelledby={`${nameId}-label`}>
            <PartHeading number={1} done={name.trim() !== ""} id={`${nameId}-label`}>
              What is the project called?
            </PartHeading>
            <div className="mt-2.5 pl-8">
              <label htmlFor={nameId} className="sr-only">
                The project's name
              </label>
              <input
                id={nameId}
                className={`${FIELD} h-10 w-full max-w-md text-[15px]`}
                value={name}
                maxLength={60}
                autoFocus
                autoComplete="off"
                placeholder="For example: Acme Studio, or Habit Tracker"
                onChange={(event) => setName(event.target.value)}
              />
              <p className="mt-1.5 text-[12px] text-ink-3">Use the name of one product or one client. You can rename it later.</p>
            </div>
          </section>
        )}

        <fieldset className={needsName ? "mt-8" : "mt-7"}>
          {needsName ? (
            <legend className="contents">
              <PartHeading number={2} done={kind !== null}>
                What kind of project is it?
              </PartHeading>
            </legend>
          ) : (
            <legend className="sr-only">The kind of project</legend>
          )}
          {needsName && (
            <p className="mt-1 pl-8 text-[13px] text-ink-2">Catervas uses this to give you a short checklist to your first finished piece of work.</p>
          )}
          <div className={`mt-3 grid gap-2 sm:grid-cols-2 ${needsName ? "sm:pl-8" : ""}`}>
            {CHOICES.map((choice) => (
              <KindCard key={choice.id} choice={choice} chosen={kind === choice.id} onChoose={() => setKind(choice.id)} />
            ))}
          </div>
          {kind === "other" && (
            <div className={`pop-in mt-3 ${needsName ? "sm:pl-8" : ""}`}>
              <label htmlFor={wordsId} className="block text-[13px] font-medium">
                Describe the project in a few words <span className="font-normal text-ink-3">(you can leave this empty)</span>
              </label>
              <input
                id={wordsId}
                className={`${FIELD} mt-1.5 w-full`}
                value={words}
                maxLength={300}
                placeholder="For example: a podcast about local history"
                onChange={(event) => setWords(event.target.value)}
              />
              <p className="mt-1 text-[12px] text-ink-3">Catervas keeps these words to remember what the project is for. You can change or remove them in Settings.</p>
            </div>
          )}
        </fieldset>

        <div className={`mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 ${needsName ? "sm:pl-8" : ""}`}>
          {needsName && <WorkspaceProgram value={workspaceProgram} onChange={setWorkspaceProgram} />}
          <Button type="submit" variant="primary" disabled={!ready || busy} aria-busy={busy}>
            {needsName ? (busy ? "Making the workspace…" : "Make the workspace") : "Use this checklist"}
          </Button>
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
        {needsName && (
          <p className="mt-3 text-[12px] text-ink-3 sm:pl-8">
            Each later product or client gets a new workspace, from the switcher at the top left.
          </p>
        )}
      </form>
    </main>
  );
}

/** The number of a part of the question, ticked once that part is answered, and its question. */
function PartHeading({ number, done, id, children }: { number: number; done: boolean; id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-[16px] font-semibold">
      <span
        aria-hidden
        className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors ${
          done ? "bg-run text-canvas" : "border border-ink text-ink"
        }`}
      >
        {done ? <Check size={12} strokeWidth={3} /> : number}
      </span>
      {children}
    </h2>
  );
}

/** One kind of project, as a choice that looks like a card: its symbol, its name and one line on what it suits. */
function KindCard({ choice, chosen, onChoose }: { choice: Choice; chosen: boolean; onChoose: () => void }) {
  const Symbol = PROJECT_SYMBOLS[choice.id];
  return (
    <label
      className={`relative flex h-full cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-[border-color,background-color,box-shadow] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
        chosen ? "border-ink bg-raised shadow-[0_0_0_1px_var(--color-ink)]" : "border-line-mid bg-raised hover:border-line-strong hover:bg-hover"
      }`}
    >
      <input type="radio" name="first-use-kind" value={choice.id} checked={chosen} onChange={onChoose} className="sr-only" />
      <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-sunken">
        <Symbol size={28} />
      </span>
      <span className="min-w-0 pr-5">
        <span className="block text-[14px] font-semibold">{choice.title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-pretty text-ink-2">{choice.line}</span>
      </span>
      <span
        aria-hidden
        className={`absolute top-2.5 right-2.5 inline-flex size-4 items-center justify-center rounded-full transition-opacity ${
          chosen ? "bg-ink text-canvas opacity-100" : "opacity-0"
        }`}
      >
        <Check size={10} strokeWidth={3.5} />
      </span>
    </label>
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
  const KindSymbol = PROJECT_SYMBOLS[firstUse.use];

  return (
    <section aria-labelledby="first-steps" className="panel pop-in overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3">
        <ListChecks size={16} aria-hidden className="text-ink-3" />
        <div className="min-w-0 flex-1">
          <h2 id="first-steps" className="text-[14px] font-semibold">
            First steps · {done} of {steps.length}
          </h2>
          <p className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-ink-3">
            <KindSymbol size={14} className="shrink-0" />
            <span>{choice.title}.</span>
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
        Set up your first project
      </button>
    </p>
  );
}
