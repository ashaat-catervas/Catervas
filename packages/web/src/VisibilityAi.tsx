import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Link2, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { Button, ConfirmButton, FIELD } from "./ui";
import { call, CLAUDE_AGENT, dollars, KIND_WORDS, MAKERS, modelName, when, type AiQuestion, type AiReport, type AiView } from "./visibilityApi";

/*
 * Visibility's AI part: what AI assistants say about the workspace's site, through the workspace's own OpenRouter
 * account (slides 9, 10, 11 and 17 of Visibility's design). The person connects OpenRouter with a monthly limit,
 * checks the buyer questions, and then reads each week's answers on the AI answers tab, where they mark which brands
 * an answer recommends. Every screen says that the person pays OpenRouter directly and that answers through an API
 * can differ from the ChatGPT or Gemini apps.
 */

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PAYS = "You pay OpenRouter directly. Catervas provides no AI model.";
const SAMPLE =
  "One answer for each question and model, with web search. Answers through OpenRouter or through your agent can differ from what people see in the ChatGPT, Gemini or Claude apps.";

/** Slide 10: the monthly limit and the models, then OpenRouter's own page in a new tab. */
export function ConnectAi({ ai, base, onDone, onCancel, onProblem }: { ai: AiView; base: string; onDone: () => void; onCancel: () => void; onProblem: (words: string) => void }) {
  const [limit, setLimit] = useState(String(ai.monthlyLimit));
  const [models, setModels] = useState<string[]>(ai.models);
  const [opened, setOpened] = useState(false);
  const finished = useRef(false);
  useEffect(() => {
    if (opened && ai.connected && !finished.current) {
      finished.current = true;
      onDone();
    }
  }, [opened, ai.connected, onDone]);
  const start = async () => {
    // The tab opens at once, while the press still counts as the person's.
    const tab = window.open("about:blank", "_blank");
    try {
      await call("PUT", `${base}/ai`, { monthlyLimit: Number(limit), models });
      const { url } = await call<{ url: string }>("POST", `${base}/openrouter`);
      if (tab) tab.location.href = url;
      else window.location.href = url;
      setOpened(true);
    } catch (error) {
      tab?.close();
      onProblem((error as Error).message);
    }
  };
  const toggle = (model: string) => setModels(models.includes(model) ? models.filter((each) => each !== model) : [...models, model]);
  // Claude through the workspace's own agent needs no OpenRouter account, so it can be the only choice.
  const onlyClaude = async () => {
    try {
      await call("PUT", `${base}/ai`, { models: [CLAUDE_AGENT] });
      finished.current = true;
      onDone();
    } catch (error) {
      onProblem((error as Error).message);
    }
  };
  return (
    <section className="mx-auto max-w-xl space-y-4 rounded-2xl border border-line bg-panel p-6">
      <h2 className="text-[20px] font-semibold tracking-tight text-ink">Ask AI assistants about your site</h2>
      <p className="text-ink-2">Each week, Visibility asks your buyer questions to these AI models, with web search on.</p>
      <label className="block space-y-1.5">
        <span className="block text-[12px] font-medium text-ink-2">Monthly limit</span>
        <span className="flex items-center gap-2">
          <span className="text-ink-2">US$</span>
          <input className={`${FIELD} w-28`} inputMode="decimal" value={limit} aria-label="Monthly limit in US dollars" onChange={(event) => setLimit(event.target.value)} />
        </span>
        <span className="block text-ink-3">Visibility stops at this limit.</span>
      </label>
      <div className="space-y-1.5">
        <span className="block text-[12px] font-medium text-ink-2">Models</span>
        <div className="flex flex-wrap gap-2">
          {[
            ...MAKERS.map((maker) => maker.model),
            ...(ai.claude.available ? [CLAUDE_AGENT] : []),
            ...models.filter((model) => !MAKERS.some((maker) => maker.model === model) && model !== CLAUDE_AGENT),
          ].map((model) => {
            const on = models.includes(model);
            const maker = MAKERS.find((each) => each.model === model);
            return (
              <button
                key={model}
                type="button"
                aria-pressed={on}
                title={model}
                onClick={() => toggle(model)}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 ${on ? "border-[var(--color-ws-teal)] bg-hover font-medium text-ink" : "border-line text-ink-3"}`}
              >
                {on && <Check size={13} aria-hidden />} {maker ? maker.name : model === CLAUDE_AGENT ? `Claude, through ${ai.claude.agent}` : modelName(model)}
              </button>
            );
          })}
        </div>
      </div>
      {opened ? (
        <p className="text-ink-2">Approve on OpenRouter's page in the new tab. This page goes on by itself when OpenRouter is connected.</p>
      ) : (
        <Button variant="primary" className="w-full justify-center" disabled={models.length === 0 || !(Number(limit) >= 1)} onClick={() => void start()}>
          Continue to OpenRouter
        </Button>
      )}
      <p className="text-[12px] text-ink-3">{PAYS} OpenRouter gives this workspace a key of your own account, which Catervas keeps for this workspace only.</p>
      {ai.claude.available ? (
        <div className="space-y-2 rounded-xl bg-sunken p-4">
          <p className="text-ink-2">
            {ai.claude.agent} runs Claude Code on your own Claude sign-in, so Visibility can also ask Claude through it. Each question goes to {ai.claude.agent} in a new conversation with nothing of this workspace in it, and Claude searches the web when it chooses to. It costs nothing on OpenRouter. It uses your Claude plan's usage, or costs money if Claude Code signs in with a pay-as-you-go Console account.
          </p>
          <Button variant="plain" onClick={() => void onlyClaude()}>
            Use only Claude through {ai.claude.agent}
          </Button>
        </div>
      ) : (
        ai.claude.reason && <p className="text-[12px] text-ink-3">Claude through your agent is not offered: {ai.claude.reason}</p>
      )}
      <Button variant="quiet" onClick={onCancel}>
        Cancel
      </Button>
    </section>
  );
}

/** Slide 11: Visibility suggests buyer questions; the person keeps, changes or adds them, then saves. */
export function QuestionsStep({ ai, base, onDone, onCancel, onProblem }: { ai: AiView; base: string; onDone: () => void; onCancel: () => void; onProblem: (words: string) => void }) {
  type Row = { id?: string; text: string; kind: AiQuestion["kind"]; keep: boolean };
  const [rows, setRows] = useState<Row[]>(ai.questions.map((question) => ({ ...question, keep: true })));
  const [busy, setBusy] = useState<"suggest" | "save" | null>(null);
  const suggest = async () => {
    setBusy("suggest");
    try {
      const { questions } = await call<{ questions: { text: string; kind: AiQuestion["kind"] }[] }>("POST", `${base}/questions/suggest`);
      const known = new Set(rows.map((row) => row.text.toLowerCase()));
      setRows([...rows, ...questions.filter((question) => !known.has(question.text.toLowerCase())).map((question) => ({ ...question, keep: true }))]);
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const kept = rows.filter((row) => row.keep && row.text.trim().length >= 3);
  const save = async () => {
    setBusy("save");
    try {
      await call("PUT", `${base}/questions`, { questions: kept.map(({ id, text, kind }) => ({ ...(id && { id }), text: text.trim(), kind })) });
      onDone();
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const change = (index: number, patch: Partial<Row>) => setRows(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  return (
    <section className="space-y-4">
      <h2 className="text-[20px] font-semibold tracking-tight text-ink">Check the buyer questions</h2>
      <p className="text-ink-2">These are the questions Visibility asks each week. Keep, change or add the ones your buyers ask.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={rows.length === 0 ? "primary" : "plain"} disabled={busy !== null} onClick={() => void suggest()}>
          <Sparkles size={14} aria-hidden /> {busy === "suggest" ? "Suggesting…" : "Suggest questions"}
        </Button>
        <span className="text-ink-3">One call to the cheapest of your models, on your OpenRouter account.</span>
      </div>
      {rows.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line bg-panel">
          {rows.map((row, index) => (
            <li key={row.id ?? `new-${index}`} className="flex flex-wrap items-center gap-3 px-4 py-2">
              <input type="checkbox" checked={row.keep} aria-label={`Keep "${row.text}"`} onChange={() => change(index, { keep: !row.keep })} />
              <input className={`${FIELD} min-w-0 flex-1`} value={row.text} aria-label="Question" onChange={(event) => change(index, { text: event.target.value })} />
              <select className={`${FIELD} w-40`} value={row.kind} aria-label="Kind of question" onChange={(event) => change(index, { kind: event.target.value as AiQuestion["kind"] })}>
                {(Object.keys(KIND_WORDS) as AiQuestion["kind"][]).map((kind) => (
                  <option key={kind} value={kind}>
                    {KIND_WORDS[kind]}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy !== null || kept.length === 0} onClick={() => void save()}>
          {kept.length === 1 ? "Save 1 question" : `Save ${kept.length} questions`}
        </Button>
        <Button variant="plain" onClick={() => setRows([...rows, { text: "", kind: "buying", keep: true }])}>
          <Plus size={14} aria-hidden /> Add a question
        </Button>
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </section>
  );
}

/** What the tile on Visibility's Overview says about AI answers (slide 9). */
export function NamedByAiTile({ ai, report, onConnect, tile }: { ai: AiView | null; report: AiReport | null; onConnect: () => void; tile: (props: { label: string; value: string; note: ReactNode; good?: boolean | null }) => ReactNode }) {
  if (!ai) return tile({ label: "Named by AI", value: "Coming soon", note: "Not offered here" });
  if (!ai.canAsk || ai.questions.length === 0) {
    return tile({
      label: "Named by AI",
      value: "Not set up",
      note: (
        <button className="font-medium text-[var(--color-focus)] underline-offset-2 hover:underline" onClick={onConnect}>
          {ai.canAsk ? "Add buyer questions" : "Connect OpenRouter"}
        </button>
      ),
    });
  }
  if (!report || report.rate === null) return tile({ label: "Named by AI", value: "Not asked yet", note: ai.ask.words });
  const moved = report.rateBefore === null ? null : Math.round((report.rate - report.rateBefore) * 100);
  return tile({
    label: "Named by AI",
    value: `${Math.round(report.rate * 100)}%`,
    note: moved === null ? "of answers, one sample" : moved === 0 ? "No change" : `${Math.abs(moved)} points ${moved > 0 ? "more" : "less"} than the week before`,
    good: moved === null || moved === 0 ? null : moved > 0,
  });
}

/** The AI answers tab: each question's answers of one week, who they name, and the person's marks. */
export function AiAnswersTab({ ai, base, brandNames, onChange, onProblem }: { ai: AiView; base: string; brandNames: { brand: string[]; competitors: string[] }; onChange: () => void; onProblem: (words: string) => void }) {
  const [week, setWeek] = useState<string | null>(null);
  const [report, setReport] = useState<AiReport | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const lastRun = ai.lastRunAt;
  const running = ai.running;
  useEffect(() => {
    void call<AiReport>("GET", `${base}/answers${week ? `?week=${week}` : ""}`).then(setReport, (error: Error) => onProblem(error.message));
  }, [base, week, lastRun, running, onProblem]);
  const askNow = async () => {
    try {
      await call("POST", `${base}/ask`);
      onChange();
    } catch (error) {
      onProblem((error as Error).message);
    }
  };
  const mark = async (questionId: string, model: string, recommends: string[]) => {
    try {
      setReport(await call<AiReport>("PUT", `${base}/answers/recommends`, { week: report!.week, questionId, model, recommends }));
    } catch (error) {
      onProblem((error as Error).message);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {report && report.weeks.length > 0 && (
          <select className={`${FIELD} w-72`} value={report.week ?? ""} aria-label="Week" onChange={(event) => setWeek(event.target.value)}>
            {report.weeks.map((each) => (
              <option key={each} value={each}>
                Week of {new Date(`${each}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}
              </option>
            ))}
          </select>
        )}
        <span className="text-ink-3">
          {ai.running && ai.progress
            ? `Asking… ${ai.progress.answered} of ${ai.progress.expected} answers`
            : `${ai.ask.words}.${ai.connected ? ` ${dollars(ai.spentThisMonth)} of ${dollars(ai.monthlyLimit)} spent this month on OpenRouter.` : ""}`}
        </span>
        <Button variant="plain" className="ml-auto" disabled={ai.running || !ai.canAsk} onClick={() => void askNow()}>
          <RefreshCw size={14} aria-hidden /> Ask now
        </Button>
      </div>
      {ai.lastError && <p className="rounded-lg bg-fail-soft px-3 py-2 text-fail-ink">{ai.lastError}</p>}
      <p className="text-ink-3">
        {SAMPLE} Questions about the brand by name are left out of the share that names it.{" "}
        {ai.connected ? PAYS : `Claude through your agent uses your own Claude sign-in, and costs nothing on OpenRouter. Claude searches the web when it chooses to.`}
      </p>
      {!report || report.week === null ? (
        <div className="rounded-xl border border-line bg-panel p-6 text-ink-2">
          <p className="font-medium text-ink">No answers yet</p>
          <p className="mt-1">Visibility asks your {ai.questions.length} questions {ai.ask.words.toLowerCase()}. Press Ask now to ask them at once.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Summary label="Answers that name you" value={report.rate === null ? "—" : `${Math.round(report.rate * 100)}%`} note={`${report.answers} answers this week`} />
            <Summary label="Week before" value={report.rateBefore === null ? "—" : `${Math.round(report.rateBefore * 100)}%`} note="Same questions and models" />
            <Summary
              label="Competitors named"
              value={report.competitors.length === 0 ? "None" : report.competitors[0]!.name}
              note={report.competitors.length === 0 ? "In no answer" : report.competitors.map((each) => `${each.name} (${each.answers})`).join(", ")}
            />
          </div>
          <ul className="space-y-3">
            {report.questions.map((question) => (
              <li key={question.id} className="rounded-xl border border-line bg-panel">
                <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1 font-medium text-ink">{question.text}</span>
                  <span className="rounded-full bg-hover px-2 py-0.5 text-[11px] text-ink-3">{KIND_WORDS[question.kind]}</span>
                  <History history={question.history} />
                </div>
                {question.answers.length === 0 ? (
                  <p className="border-t border-line px-4 py-2 text-ink-3">Not asked this week.</p>
                ) : (
                  <ul className="divide-y divide-line border-t border-line">
                    {question.answers.map((answer) => {
                      const id = `${question.id} ${answer.model}`;
                      const shown = open === id;
                      const names = [...new Set([...brandNames.brand.filter((name) => answer.named.includes(name)), ...answer.competitors])];
                      return (
                        <li key={answer.model} className="px-4 py-2">
                          <button className="flex w-full flex-wrap items-center gap-3 text-left" aria-expanded={shown} onClick={() => setOpen(shown ? null : id)}>
                            {shown ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
                            <span className="w-56 truncate text-ink-2" title={answer.model}>
                              {modelName(answer.model)}
                            </span>
                            <span className={answer.named.length > 0 ? "font-medium text-run-ink" : "text-ink-3"}>{answer.named.length > 0 ? "Names you" : "Does not name you"}</span>
                            {answer.linked && (
                              <span className="flex items-center gap-1 text-ink-2">
                                <Link2 size={13} aria-hidden /> Links to your site
                              </span>
                            )}
                            {answer.competitors.length > 0 && <span className="text-ink-3">Names {answer.competitors.join(", ")}</span>}
                          </button>
                          {shown && (
                            <div className="mt-2 space-y-2 pl-6">
                              {/* Written by a model, from pages of the web: shown as plain text, never as a page or links of Catervas. */}
                              <p className="max-h-80 overflow-y-auto rounded-lg bg-sunken p-3 whitespace-pre-wrap text-ink-2">{answer.text}</p>
                              {answer.citations.length > 0 && (
                                <ul className="space-y-0.5">
                                  {answer.citations.map((citation) => (
                                    <li key={citation.url} className="truncate">
                                      <a className="text-[var(--color-focus)] underline-offset-2 hover:underline" href={citation.url} target="_blank" rel="noreferrer noopener">
                                        {citation.title || citation.url}
                                      </a>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {names.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-ink-3">Recommends:</span>
                                  {names.map((name) => {
                                    const on = answer.recommends?.includes(name) ?? false;
                                    return (
                                      <button
                                        key={name}
                                        aria-pressed={on}
                                        className={`rounded-full border px-2.5 py-0.5 ${on ? "border-[var(--color-ws-teal)] bg-hover font-medium" : "border-line text-ink-3"}`}
                                        onClick={() => void mark(question.id, answer.model, on ? (answer.recommends ?? []).filter((each) => each !== name) : [...(answer.recommends ?? []), name])}
                                      >
                                        {on && <Check size={12} className="mr-1 inline" aria-hidden />}
                                        {name}
                                      </button>
                                    );
                                  })}
                                  <span className="text-[12px] text-ink-3">A program cannot tell a recommendation from a warning, so you mark it.</span>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Summary({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <p className="text-ink-3">{label}</p>
      <p className="mt-1 truncate text-[22px] font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-[12px] text-ink-3">{note}</p>
    </div>
  );
}

/** How many models named the brand for one question, week by week, oldest first. */
function History({ history }: { history: { week: string; named: number; of: number }[] }) {
  if (history.length < 2) return null;
  return (
    <span className="flex items-end gap-0.5" role="img" aria-label={`Named by ${history.map((each) => `${each.named} of ${each.of}`).join(", ")}, oldest week first`}>
      {history.map((each) => (
        <span
          key={each.week}
          title={`Week of ${each.week}: ${each.named} of ${each.of}`}
          className="w-1.5 rounded-sm bg-[var(--color-ws-teal)]"
          style={{ height: `${4 + (each.of === 0 ? 0 : (each.named / each.of) * 14)}px`, opacity: each.of === 0 ? 0.25 : 1 }}
        />
      ))}
    </span>
  );
}

/** The AI section of Visibility's Settings: the connection, the models, the limit, the questions and the schedule. */
export function AiSettings({ ai, base, owner, onChange, onStep, onProblem }: { ai: AiView; base: string; owner: boolean; onChange: () => void; onStep: (step: "ai" | "questions") => void; onProblem: (words: string) => void }) {
  const [limit, setLimit] = useState(String(ai.monthlyLimit));
  const [day, setDay] = useState(ai.ask.day);
  const [time, setTime] = useState(ai.ask.time);
  // The OpenRouter models, one on each line; Claude through the agent has its own box above them.
  const openRouterModels = ai.models.filter((model) => model !== CLAUDE_AGENT);
  const [models, setModels] = useState(openRouterModels.join("\n"));
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      onChange();
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const claudeChoice = ai.claude.available && (
    <label className="flex items-center gap-2 text-ink-2">
      <input
        type="checkbox"
        checked={ai.claude.chosen}
        disabled={busy || !owner}
        onChange={() => void run(() => call("PUT", `${base}/ai`, { models: ai.claude.chosen ? ai.models.filter((model) => model !== CLAUDE_AGENT) : [...ai.models, CLAUDE_AGENT] }))}
      />
      Also ask Claude through {ai.claude.agent}, on your own Claude sign-in. Each question opens a new conversation of {ai.claude.agent} with nothing of this workspace in it.
    </label>
  );
  if (!ai.connected && !ai.claude.chosen) {
    return (
      <div className="space-y-2">
        <p className="text-ink-2">OpenRouter is not connected. {PAYS}</p>
        {claudeChoice}
        {owner && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => onStep("ai")}>
              Connect OpenRouter
            </Button>
            <input className={`${FIELD} w-72`} type="password" value={key} placeholder="Or paste an OpenRouter key" aria-label="OpenRouter key" onChange={(event) => setKey(event.target.value)} />
            <Button variant="plain" disabled={busy || key.trim().length < 20} onClick={() => void run(() => call("PUT", `${base}/openrouter`, { key }).then(() => setKey("")))}>
              Use this key
            </Button>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-ink-2">
        {ai.connected
          ? `OpenRouter is connected${ai.keyWay === "pasted" ? " with a pasted key" : ""}. ${dollars(ai.spentThisMonth)} of ${dollars(ai.monthlyLimit)} spent this month. ${PAYS}`
          : "OpenRouter is not connected, so Visibility asks only Claude through your agent."}
      </p>
      {claudeChoice}
      {!ai.claude.available && ai.claude.chosen && <p className="text-fail-ink">Claude through your agent cannot be asked: {ai.claude.reason}</p>}
      {owner && ai.connected && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-ink-2">Monthly limit US$</span>
            <input className={`${FIELD} w-24`} inputMode="decimal" value={limit} aria-label="Monthly limit in US dollars" onChange={(event) => setLimit(event.target.value)} />
            <Button variant="plain" disabled={busy || Number(limit) === ai.monthlyLimit} onClick={() => void run(() => call("PUT", `${base}/ai`, { monthlyLimit: Number(limit) }))}>
              Save the limit
            </Button>
          </div>
          <label className="block space-y-1">
            <span className="block text-[12px] font-medium text-ink-2">Models, one on each line, as OpenRouter names them</span>
            <textarea className={`${FIELD} h-24 w-full max-w-md font-mono text-[12px]`} value={models} onChange={(event) => setModels(event.target.value)} />
          </label>
          <Button
            variant="plain"
            disabled={busy || models.trim() === openRouterModels.join("\n")}
            onClick={() => void run(() => call("PUT", `${base}/ai`, { models: [...models.split(/\s+/).filter(Boolean), ...(ai.claude.chosen ? [CLAUDE_AGENT] : [])] }))}
          >
            Save the models
          </Button>
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-ink-2">{ai.questions.length} buyer questions.</span>
        <Button variant="plain" onClick={() => onStep("questions")}>
          Change the questions
        </Button>
      </div>
      <p className="pt-1 font-medium text-ink">Ask the AI assistants</p>
      <div className="flex flex-wrap items-center gap-2">
        <select className={`${FIELD} w-44`} value={day} aria-label="Day to ask the AI assistants" onChange={(event) => setDay(Number(event.target.value))}>
          {WEEKDAYS.map((name, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
        </select>
        <input type="time" className={`${FIELD} w-36`} value={time} aria-label="Time to ask the AI assistants" onChange={(event) => setTime(event.target.value)} />
        <Button variant="plain" disabled={busy || (day === ai.ask.day && time === ai.ask.time)} onClick={() => void run(() => call("PUT", `${base}/ai`, { askDay: day, askTime: time }))}>
          Save the day and time
        </Button>
        {ai.lastRunAt && <span className="text-ink-3">Last asked: {when(ai.lastRunAt)}.</span>}
      </div>
      {owner && !ai.connected && (
        <Button variant="plain" onClick={() => onStep("ai")}>
          Connect OpenRouter too
        </Button>
      )}
      {owner && ai.connected && (
        <ConfirmButton
          confirmLabel="Disconnect"
          question="Catervas forgets the key. The questions and answers stay. The key still exists on OpenRouter, where you can delete it."
          onConfirm={() => void run(() => call("DELETE", `${base}/openrouter`))}
        >
          <X size={14} aria-hidden /> Disconnect OpenRouter
        </ConfirmButton>
      )}
    </div>
  );
}
