import { ServiceLogo } from "./Catalog";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Circle, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { VisibilitySymbol } from "./placeSymbols";
import { countryName, deviceName } from "./countries";
import { AiAnswersTab, AiSettings, ConnectAi, NamedByAiTile, QuestionsStep } from "./VisibilityAi";
import { FixesTab, TopFixes } from "./VisibilityFixes";
import { BlogDraftsTab, DraftLimits, PublishSettings } from "./VisibilityDrafts";
import { LinksTab } from "./VisibilityLinks";
import { call, CLAUDE_AGENT, when, type AiReport, type AiView } from "./visibilityApi";
import type { AgentView, GroupView, JobSummary } from "@catervas/daemon";
import { wakesWords } from "./JobParts";
import { VisibilityHero } from "./VisibilityHome";
import { mayManagePeople, type Members } from "./people";
import { store, useCatervas } from "./store";
import { Button, ConfirmButton, FIELD } from "./ui";

/*
 * Visibility, the app under Apps that shows how Google finds the workspace's site (owner, 5 December 2026). The
 * screens follow the slides "Visibility: how people find, start and set up the app". In order: the first open shows a
 * list of tasks. The person connects Google Search Console, chooses the workspace's sites, and describes the brand.
 * Catervas then reads the numbers, and the app shows the report with its tabs: Overview, Google, AI answers and
 * Settings. Asking AI assistants (VisibilityAi.tsx) works alone too, with the workspace's own OpenRouter account.
 * Publishing posts comes in a later part, so its task says "Coming soon". The daily reading
 * and the weekly report also show on the workspace's Schedule, as work Catervas does itself (VisibilityTimers).
 */

interface Brand {
  name: string;
  otherNames: string[];
  competitors: string[];
  exclude: string[];
}

interface Site {
  siteUrl: string;
  label: string;
  kind: "domain" | "prefix";
  importedAt: number | null;
  lastDay: string | null;
}

interface View {
  google: { connected: boolean; lapsed: boolean; way: "own" | "relay" | "none" };
  sites: Site[];
  brand: Brand | null;
  brandSuggestion: Brand;
  refresh: { running: boolean; time: string; lastSuccessAt: number | null; lastAttemptAt: number | null; lastError: string | null };
  schedule: { read: Timer; report: Timer & { day: number } };
  /** The workspace's jobs that belong to Visibility, oldest first. */
  jobIds: string[];
  inspectionError: string | null;
  ai: AiView | null;
}

interface Timer {
  days: number[];
  time: string;
  words: string;
  nextWake: number | null;
}

interface Inspection {
  page: string;
  verdict: string;
  coverage: string;
  lastCrawl: string | null;
  link: string | null;
  checkedAt: number;
}

interface GoogleSite {
  siteUrl: string;
  label: string;
  kind: "domain" | "prefix";
  chosen: boolean;
}

interface Totals {
  clicks: number;
  impressions: number;
  position: number;
  ctr: number;
}

interface Row extends Totals {
  key: string;
  clicksBefore: number;
}

interface Report {
  siteUrl: string;
  lastDay: string | null;
  week: Totals | null;
  weekBefore: Totals | null;
  days: { day: string; clicks: number; impressions: number; position: number }[];
  queries: Row[];
  pages: Row[];
  nearFirstPage: Row[];
  countries: Row[];
  devices: Row[];
  indexing: { checked: number; problems: Inspection[] };
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Tab = "overview" | "google" | "ai" | "fixes" | "links" | "drafts" | "settings";
type Step = "list" | "connect" | "sites" | "brand" | "ai" | "questions";
type Range = "28d" | "3m" | "16m";


const number = (value: number) => Math.round(value).toLocaleString();
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

/** The change from one number to another in words, such as "8% more than the week before". */
function change(now: number, before: number, better: "more" | "less" = "more"): { words: string; good: boolean | null } {
  if (before === 0) return { words: now === 0 ? "No change" : "New this week", good: now === 0 ? null : true };
  const ratio = (now - before) / before;
  if (Math.abs(ratio) < 0.005) return { words: "No change", good: null };
  const words = `${Math.abs(Math.round(ratio * 100))}% ${ratio > 0 ? "more" : "less"} than the week before`;
  return { words, good: better === "more" ? ratio > 0 : ratio < 0 };
}

/** The tab the next open of Visibility shows, such as Settings from the Schedule's Change button; read once. */
let tabToOpen: Tab | null = null;

/** Open a workspace's Visibility on its Settings tab, where its schedule is changed. */
export function openVisibilitySettings(groupId: string): void {
  tabToOpen = "settings";
  store.showGroup(groupId, "visibility");
}

export function VisibilityApp({ group, people, members }: { group: GroupView; people: Members | undefined; members: AgentView[] }) {
  const [view, setView] = useState<View | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [tab, setTab] = useState<Tab>(() => {
    const asked = tabToOpen ?? "overview";
    tabToOpen = null;
    return asked;
  });
  // On a person's own computer there is one person, the Owner. Where others share the workspace, only an Owner connects Google.
  const owner = people === undefined || mayManagePeople(people);
  const base = `/api/groups/${group.id}/visibility`;

  const load = useCallback(async () => {
    try {
      setView(await call<View>("GET", base));
    } catch (error) {
      setProblem((error as Error).message);
    }
  }, [base]);
  useEffect(() => {
    setView(null);
    setStep(null);
    void load();
  }, [load]);
  // While Google is being connected, or numbers read, the view is read again every two seconds.
  const waiting =
    step === "connect" || step === "ai" || (view?.refresh.running ?? false) || (view?.ai?.running ?? false) || (view !== null && view.sites.some((site) => site.importedAt === null));
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void load(), 2000);
    return () => clearInterval(timer);
  }, [waiting, load]);

  if (!view) return <p className="text-[13px] text-ink-3">{problem ?? "Opening Visibility…"}</p>;

  // Each task works alone: the report shows once Google is connected and a site chosen, or once AI assistants have
  // questions to ask, with or without the other.
  const ready = (view.google.connected && view.sites.length > 0) || (view.ai !== null && view.ai.canAsk && view.ai.questions.length > 0);
  const shown = step ?? (ready ? null : "list");
  const take = (next: View) => {
    setView(next);
    setProblem(null);
  };
  // The message box to the workspace's agent leads the dashboard, and the first open too, as the agent can help set up.
  const hero = (
    <VisibilityHero
      members={members}
      base={base}
      stamp={`${view.refresh.lastSuccessAt}-${view.ai?.lastRunAt}-${view.brand?.name}`}
      brandName={view.brand?.name ?? null}
      workspaceName={group.name}
      openRouter={view.ai ? view.ai.canAsk : null}
      googleSites={view.sites.length}
      onSettings={() => {
        setStep(null);
        setTab("settings");
      }}
      onProblem={setProblem}
    />
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4 text-[13px]">
      {problem && (
        <p role="alert" className="rounded-lg bg-fail-soft px-3 py-2 text-fail-ink">
          {problem}
        </p>
      )}
      {shown === "list" && (
        <>
          {hero}
          <SetupList view={view} owner={owner} groupName={group.name} onStep={setStep} />
        </>
      )}
      {shown === "connect" && (
        <ConnectGoogle
          view={view}
          base={base}
          onDone={(next) => {
            take(next);
            setStep(next.sites.length > 0 ? null : "sites");
          }}
          onCancel={() => setStep(null)}
          onProblem={setProblem}
          reload={load}
        />
      )}
      {shown === "sites" && <ChooseSites base={base} onDone={(next) => (take(next), setStep(next.brand ? null : "brand"))} onCancel={() => setStep(null)} onProblem={setProblem} />}
      {shown === "brand" && (
        <BrandStep view={view} base={base} owner={owner} onDone={(next) => (take(next), setStep(null))} onCancel={() => setStep(null)} onConnect={() => setStep("ai")} onProblem={setProblem} />
      )}
      {shown === "ai" && view.ai && (
        <ConnectAi
          ai={view.ai}
          base={base}
          onDone={() => {
            void load();
            setStep(view.brand ? "questions" : "brand");
          }}
          onCancel={() => setStep(null)}
          onProblem={setProblem}
        />
      )}
      {shown === "questions" && view.ai && (
        <QuestionsStep
          ai={view.ai}
          base={base}
          onDone={() => {
            void load();
            setStep(null);
            setTab("ai");
          }}
          onCancel={() => setStep(null)}
          onProblem={setProblem}
        />
      )}
      {shown === null && (
        <>
          <nav role="tablist" aria-label="Visibility" className="flex gap-1 overflow-x-auto border-b border-line pb-2">
            {(
              [
                ["overview", "Dashboard"],
                ["google", "Google"],
                ...(view.ai ? ([["ai", "AI answers"]] as const) : []),
                ["fixes", "Fixes"],
                ...(view.ai ? ([["links", "Links"]] as const) : []),
                ["drafts", "Blog drafts"],
                ["settings", "Settings"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                className={`shrink-0 rounded-md px-3 py-1.5 whitespace-nowrap ${tab === id ? "bg-hover font-medium text-ink" : "text-ink-2 hover:text-ink"}`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </nav>
          {tab === "overview" && hero}
          {tab === "fixes" ? (
            <FixesTab base={base} groupId={group.id} stamp={`${view.refresh.lastSuccessAt}-${view.ai?.lastRunAt}`} onProblem={setProblem} />
          ) : tab === "links" ? (
            <LinksTab base={base} groupId={group.id} stamp={`${view.refresh.lastSuccessAt}-${view.ai?.lastRunAt}`} onProblem={setProblem} />
          ) : tab === "drafts" ? (
            <BlogDraftsTab base={base} groupId={group.id} stamp={view.refresh.lastSuccessAt} onProblem={setProblem} />
          ) : tab === "settings" ? (
            <SettingsTab view={view} base={base} owner={owner} onChange={take} onReload={load} onStep={setStep} onProblem={setProblem} />
          ) : tab === "ai" && view.ai ? (
            view.ai.canAsk && view.ai.questions.length > 0 ? (
              <AiAnswersTab
                ai={view.ai}
                base={base}
                brandNames={{ brand: view.brand ? [view.brand.name, ...view.brand.otherNames] : [], competitors: view.brand?.competitors ?? [] }}
                onChange={() => void load()}
                onProblem={setProblem}
              />
            ) : (
              <NotSetUp words={view.ai.canAsk ? "Add the buyer questions that Visibility asks each week." : "Connect your own OpenRouter account to ask AI assistants about your site."} button={view.ai.canAsk ? "Add buyer questions" : "Connect OpenRouter"} onPress={() => setStep(view.ai!.canAsk ? "questions" : "ai")} />
            )
          ) : view.sites.length === 0 ? (
            <NotSetUp logo="googlesearchconsole" words="Connect Google Search Console to see how Google finds your site." button={view.google.connected ? "Choose sites" : "Connect Google Search Console"} onPress={() => setStep(view.google.connected ? "sites" : "connect")} />
          ) : (
            <ReportTabs view={view} base={base} tab={tab} onProblem={setProblem} onStep={setStep} onTab={setTab} />
          )}
        </>
      )}
    </div>
  );
}

/** A tab whose task is not done yet: what it needs, and the button that starts it. */
function NotSetUp({ words, button, onPress, logo }: { words: string; button: string; onPress: () => void; logo?: string }) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-panel p-6">
      {logo && <ServiceLogo name={logo} size={40} />}
      <p className="text-ink-2">{words}</p>
      <Button variant="primary" onClick={onPress}>
        {button}
      </Button>
    </div>
  );
}

/** The first open: four tasks, each of which works alone. */
function SetupList({ view, owner, groupName, onStep }: { view: View; owner: boolean; groupName: string; onStep: (step: Step) => void }) {
  const connected = view.google.connected && view.sites.length > 0;
  const tasks: { title: string; words: string; done: boolean; button: ReactNode; optional?: boolean; logo?: string }[] = [
    {
      title: "Connect Google Search Console",
      logo: "googlesearchconsole",
      words: view.google.lapsed ? "Google ended the sign-in. Connect again to go on." : "Your clicks, searches and positions in Google",
      done: connected,
      button: owner ? (
        <Button variant={connected ? "plain" : "primary"} onClick={() => onStep(view.google.connected ? "sites" : "connect")}>
          {connected ? "Change" : view.google.connected ? "Choose sites" : "Start"}
        </Button>
      ) : (
        <span className="text-ink-3">An Owner of {groupName} connects it</span>
      ),
    },
    {
      title: "Describe your brand",
      words: "Its names, its competitors and words to exclude",
      done: view.brand !== null,
      button: (
        <Button variant={view.brand ? "plain" : connected ? "primary" : "plain"} onClick={() => onStep("brand")}>
          {view.brand ? "Change" : "Start"}
        </Button>
      ),
    },
    view.ai
      ? {
          title: "Ask AI assistants",
          words: view.ai.canAsk ? `${view.ai.questions.length} buyer questions, ${view.ai.ask.words.toLowerCase()}` : "Needs your own OpenRouter account",
          done: view.ai.canAsk && view.ai.questions.length > 0,
          optional: true,
          button: owner || view.ai.canAsk ? (
            <Button variant="plain" onClick={() => onStep(view.ai!.canAsk ? "questions" : "ai")}>
              {view.ai.canAsk ? (view.ai.questions.length > 0 ? "Change" : "Add questions") : "Connect"}
            </Button>
          ) : (
            <span className="text-ink-3">An Owner of {groupName} connects it</span>
          ),
        }
      : { title: "Ask AI assistants", words: "Needs your own OpenRouter account", done: false, optional: true, button: <ComingSoon /> },
    { title: "Choose where posts go", words: "WordPress or a GitHub pull request", done: false, optional: true, button: <ComingSoon /> },
  ];
  return (
    <section className="space-y-4">
      <h2 className="text-[20px] font-semibold tracking-tight text-ink">See how Google and AI assistants find your site</h2>
      <ol className="space-y-2">
        {tasks.map((task) => (
          <li key={task.title} className="flex items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3">
            {task.done ? <Check size={20} className="shrink-0 text-run" aria-label="Done" /> : <Circle size={20} className="shrink-0 text-ink-3" aria-label="Not done" />}
            {task.logo && <ServiceLogo name={task.logo} size={32} />}
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-ink">{task.title}</span>
              <span className="block text-ink-3">{task.words}</span>
            </span>
            {task.optional && <span className="rounded-full bg-hover px-2 py-0.5 text-[11px] text-ink-3">Optional</span>}
            {task.button}
          </li>
        ))}
      </ol>
      {view.google.connected && view.sites.length > 0 && view.brand === null && <p className="text-ink-3">Visibility reads your numbers now. Describe the brand while you wait.</p>}
    </section>
  );
}

function ComingSoon() {
  return <span className="rounded-full bg-hover px-2 py-0.5 text-[11px] font-medium text-ink-3">Coming soon</span>;
}

/** The window that says what Visibility reads, then opens Google's page in a new tab. */
function ConnectGoogle({
  view,
  base,
  onDone,
  onCancel,
  onProblem,
  reload,
}: {
  view: View;
  base: string;
  onDone: (next: View) => void;
  onCancel: () => void;
  onProblem: (words: string) => void;
  reload: () => Promise<void>;
}) {
  const [opened, setOpened] = useState(false);
  const done = useRef(false);
  // In the cloud a person registers no apps of their own, so without Catervas's Google app there is no way in yet.
  const ownApps = useCatervas().offers.ownApps;
  const noWay = view.google.way === "none" && !ownApps;
  useEffect(() => {
    if (opened && view.google.connected && !done.current) {
      done.current = true;
      onDone(view);
    }
  }, [opened, view, onDone]);

  const start = async () => {
    // The tab opens at once, while the press still counts as the person's. Where the person must register a Google
    // app of their own first, the steps are shown, and the press that saves the app opens the tab.
    const tab = await store.googleSignInTab();
    if (tab === undefined) return;
    try {
      const { url } = await call<{ url: string }>("POST", `${base}/connect`);
      if (tab) tab.location.href = url;
      else window.location.href = url;
      setOpened(true);
    } catch (error) {
      tab?.close();
      onProblem((error as Error).message);
    }
  };

  return (
    <section className="mx-auto max-w-xl space-y-4 rounded-2xl border border-line bg-panel p-6">
      <h2 className="flex items-center gap-3 text-[20px] font-semibold tracking-tight text-ink">
        <ServiceLogo name="googlesearchconsole" size={40} />
        Connect Google Search Console
      </h2>
      <p className="text-ink-2">Visibility reads your clicks, searches and positions. It never changes anything in Google.</p>
      <p className="text-ink-3">The sign-in belongs to this workspace only.</p>
      {opened ? (
        <div className="space-y-2">
          <p className="text-ink-2">Approve on Google's page in the new tab. This page goes on by itself when Google is connected.</p>
          <Button variant="plain" onClick={() => void reload()}>
            I approved it
          </Button>
        </div>
      ) : (
        <Button variant="primary" className="w-full justify-center" disabled={noWay} onClick={() => void start()}>
          Continue to Google
        </Button>
      )}
      <p className="text-[12px] text-ink-3">
        {view.google.way === "own"
          ? "Uses the Google app you registered under Settings, Your own apps."
          : view.google.way === "relay"
            ? "Uses Catervas's Google app, through catervas.com."
            : ownApps
              ? "Catervas's Google app is not ready yet, so Google asks for an app of your own first. The steps take about five minutes."
              : "Catervas's Google app is not ready yet, so Google cannot be connected here for now. The AI answers work without Google."}{" "}
        {view.google.way === "relay" && ownApps && (
          <button className="font-medium text-[var(--color-focus)] underline-offset-2 hover:underline" onClick={() => void store.setUpApp("google", false)}>
            Use your own Google app instead
          </button>
        )}
      </p>
      <Button variant="quiet" onClick={onCancel}>
        Cancel
      </Button>
    </section>
  );
}

/** Google lists the sites that the account can see; the person ticks the ones that belong to this workspace. */
function ChooseSites({ base, onDone, onCancel, onProblem }: { base: string; onDone: (next: View) => void; onCancel: () => void; onProblem: (words: string) => void }) {
  const [sites, setSites] = useState<GoogleSite[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    void call<GoogleSite[]>("GET", `${base}/google-sites`).then(
      (found) => {
        setSites(found);
        setChosen(new Set(found.filter((site) => site.chosen).map((site) => site.siteUrl)));
      },
      (error: Error) => onProblem(error.message),
    );
  }, [base, onProblem]);
  const save = async () => {
    setSaving(true);
    try {
      onDone(await call<View>("PUT", `${base}/sites`, { sites: [...chosen] }));
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const anotherAccount = async () => {
    try {
      await call<View>("DELETE", `${base}/connect`);
      onCancel();
    } catch (error) {
      onProblem((error as Error).message);
    }
  };
  return (
    <section className="space-y-4">
      <h2 className="text-[20px] font-semibold tracking-tight text-ink">Which sites belong to this workspace?</h2>
      {sites === null ? (
        <p className="text-ink-3">Asking Google for the sites…</p>
      ) : sites.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-line bg-panel p-4">
          <p className="font-medium text-fail-ink">Google shows no sites</p>
          <p className="text-ink-2">This Google account sees no sites in Search Console. Add the site in Search Console, or sign in with another account.</p>
          <Button variant="plain" onClick={() => void anotherAccount()}>
            Try another account
          </Button>
        </div>
      ) : (
        <>
          <ul className="space-y-2">
            {sites.map((site) => {
              const on = chosen.has(site.siteUrl);
              return (
                <li key={site.siteUrl}>
                  <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 ${on ? "border-[var(--color-ws-teal)] bg-hover" : "border-line bg-panel"}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => {
                        const next = new Set(chosen);
                        if (on) next.delete(site.siteUrl);
                        else next.add(site.siteUrl);
                        setChosen(next);
                      }}
                    />
                    <span className={`flex-1 ${on ? "font-medium" : ""}`}>{site.label}</span>
                    <span className="text-ink-3">{site.kind === "domain" ? "Whole domain" : "One address"}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="text-ink-3">Then Visibility reads up to 16 months of data, which is the most that Google keeps. You can leave this page. Waiting on you says when the report is ready.</p>
          <div className="flex gap-2">
            <Button variant="primary" disabled={chosen.size === 0 || saving} onClick={() => void save()}>
              {chosen.size === 1 ? "Use 1 site" : `Use ${chosen.size} sites`}
            </Button>
            <Button variant="quiet" onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** A list of short words, each shown as a chip with a remove button, and a field to add one more. */
function ChipList({ label, values, onChange, placeholder }: { label: string; values: string[]; onChange: (next: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const word = draft.trim();
    if (word && !values.includes(word)) onChange([...values, word]);
    setDraft("");
  };
  return (
    <div className="space-y-1.5">
      <span className="block text-[12px] font-medium text-ink-2">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        {values.map((value) => (
          <span key={value} className="flex items-center gap-1 rounded-full bg-hover py-1 pr-1.5 pl-3">
            {value}
            <button aria-label={`Remove ${value}`} className="rounded-full p-0.5 text-ink-3 hover:text-ink" onClick={() => onChange(values.filter((each) => each !== value))}>
              <X size={13} />
            </button>
          </span>
        ))}
        <span className="flex items-center gap-1">
          <input
            className={`${FIELD} w-48`}
            value={draft}
            placeholder={placeholder}
            aria-label={`Add to ${label}`}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button variant="quiet" dense onClick={add} aria-label={`Add to ${label}`}>
            <Plus size={14} /> Add
          </Button>
        </span>
      </div>
    </div>
  );
}

/** The brand's names, its competitors and the words that look like it but mean something else. */
function BrandStep({
  view,
  base,
  owner,
  onDone,
  onCancel,
  onConnect,
  onProblem,
}: {
  view: View;
  base: string;
  owner: boolean;
  onDone: (next: View) => void;
  onCancel: () => void;
  onConnect: () => void;
  onProblem: (words: string) => void;
}) {
  const [brand, setBrand] = useState<Brand>(view.brand ?? view.brandSuggestion);
  const [saving, setSaving] = useState(false);
  const [filling, setFilling] = useState(false);
  const [filledFrom, setFilledFrom] = useState<{ id: string; path: string }[] | null>(null);
  // Filling from the pages needs a model on the workspace's OpenRouter account. Without Visibility's AI part, as in
  // the cloud, the button is not shown at all.
  const canFill = view.ai !== null && view.ai.connected && view.ai.models.some((model) => model !== CLAUDE_AGENT);
  const fill = async () => {
    setFilling(true);
    try {
      const filled = await call<{ brand: Brand; pages: { id: string; path: string }[] }>("POST", `${base}/brand/suggest`);
      // The lists gain what the pages name, after what the form holds already. A name the person typed stays; the
      // pages' name replaces only an empty name or the one guessed from the site's address.
      const merge = (had: string[], found: string[]) => {
        const kept = [...had];
        for (const each of found) if (!kept.some((item) => item.toLowerCase() === each.toLowerCase())) kept.push(each);
        return kept.slice(0, 20);
      };
      setBrand((had) => ({
        name: had.name.trim() === "" || had.name === view.brandSuggestion.name ? filled.brand.name : had.name,
        otherNames: merge(had.otherNames, filled.brand.otherNames),
        competitors: merge(had.competitors, filled.brand.competitors),
        exclude: merge(had.exclude, filled.brand.exclude),
      }));
      setFilledFrom(filled.pages);
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      setFilling(false);
    }
  };
  const save = async () => {
    setSaving(true);
    try {
      onDone(await call<View>("PUT", `${base}/brand`, brand));
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="grid gap-6 md:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        <h2 className="text-[20px] font-semibold tracking-tight text-ink">Describe your brand</h2>
        {view.ai && (
          <div className="space-y-1.5 rounded-xl border border-line bg-panel px-4 py-3">
            {canFill ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant={view.brand ? "plain" : "primary"} disabled={filling || saving} onClick={() => void fill()}>
                  <Sparkles size={14} aria-hidden /> {filling ? "Reading your pages…" : "Fill from your pages"}
                </Button>
                <span className="text-ink-3">Visibility sends the text of up to 12 of the workspace's pages to the cheapest of your models that does not search the web, in one call on your OpenRouter account.</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                {owner && (
                  <Button variant="plain" onClick={onConnect}>
                    Connect OpenRouter
                  </Button>
                )}
                <span className="text-ink-3">
                  {owner
                    ? "Connect OpenRouter, and Visibility can fill these fields from the workspace's pages."
                    : "When an Owner connects OpenRouter, Visibility can fill these fields from the workspace's pages."}
                </span>
              </div>
            )}
            {filledFrom && (
              <p className="text-ink-2" role="status">
                Filled from {filledFrom.length === 1 ? "1 page" : `${filledFrom.length} pages`}: {filledFrom.map((page) => page.path).join(", ")}. Visibility added what it found to each field. Check each field, then save.
              </p>
            )}
          </div>
        )}
        <label className="block space-y-1.5">
          <span className="block text-[12px] font-medium text-ink-2">Brand name</span>
          <input className={`${FIELD} w-full max-w-sm`} value={brand.name} onChange={(event) => setBrand({ ...brand, name: event.target.value })} />
        </label>
        <ChipList label="Other names" values={brand.otherNames} onChange={(otherNames) => setBrand({ ...brand, otherNames })} placeholder="Another name or address" />
        <ChipList label="Competitors" values={brand.competitors} onChange={(competitors) => setBrand({ ...brand, competitors })} placeholder="A competitor's name" />
        <ChipList label="Exclude answers that mean" values={brand.exclude} onChange={(exclude) => setBrand({ ...brand, exclude })} placeholder="A word that means something else" />
        <div className="flex gap-2">
          <Button variant="primary" disabled={saving || brand.name.trim() === ""} onClick={() => void save()}>
            Save the brand
          </Button>
          <Button variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
      <aside className="h-fit space-y-2 rounded-xl bg-sunken p-4">
        <p className="font-medium text-ink">Why this matters</p>
        <p className="text-ink-2">An AI answer counts as a mention only when it names this brand, not a word that looks the same.</p>
        <p className="text-ink-3">Competitors show which brands AI assistants name instead.</p>
      </aside>
    </section>
  );
}

/** The Overview and Google tabs, which read the report of the site chosen at the top. */
function ReportTabs({
  view,
  base,
  tab,
  onProblem,
  onStep,
  onTab,
}: {
  view: View;
  base: string;
  tab: Tab;
  onProblem: (words: string) => void;
  onStep: (step: Step) => void;
  onTab: (tab: Tab) => void;
}) {
  const [aiReport, setAiReport] = useState<AiReport | null>(null);
  const aiReady = (view.ai?.canAsk ?? false) && (view.ai?.questions.length ?? 0) > 0;
  const aiRun = view.ai?.lastRunAt;
  useEffect(() => {
    if (!aiReady) return;
    void call<AiReport>("GET", `${base}/answers`).then(setAiReport, () => setAiReport(null));
  }, [base, aiReady, aiRun]);
  const [site, setSite] = useState(view.sites[0]?.siteUrl ?? "");
  const [range, setRange] = useState<Range>("28d");
  const [report, setReport] = useState<Report | null>(null);
  const reading = view.sites.find((each) => each.siteUrl === site)?.importedAt === null;
  const lastSuccess = view.refresh.lastSuccessAt;
  useEffect(() => {
    if (!site) return;
    void call<Report>("GET", `${base}/report?site=${encodeURIComponent(site)}&range=${range}`).then(setReport, (error: Error) => onProblem(error.message));
  }, [base, site, range, lastSuccess, onProblem]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {view.sites.length > 1 ? (
          <select className={FIELD} value={site} aria-label="Site" onChange={(event) => setSite(event.target.value)}>
            {view.sites.map((each) => (
              <option key={each.siteUrl} value={each.siteUrl}>
                {each.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="font-medium text-ink">{view.sites[0]?.label}</span>
        )}
        <span className="text-ink-3">
          {view.refresh.running ? "Reading new numbers from Google…" : report?.lastDay ? `Google's numbers until ${report.lastDay}` : ""}
        </span>
        {tab === "google" && (
          <span className="ml-auto flex gap-1">
            {(["28d", "3m", "16m"] as const).map((each) => (
              <button key={each} className={`rounded-md px-2.5 py-1 ${range === each ? "bg-hover font-medium" : "text-ink-2"}`} onClick={() => setRange(each)}>
                {each === "28d" ? "28 days" : each === "3m" ? "3 months" : "16 months"}
              </button>
            ))}
          </span>
        )}
      </div>
      {view.refresh.lastError && (
        <p className="rounded-lg bg-fail-soft px-3 py-2 text-fail-ink">The last time Visibility read Google, it failed: {view.refresh.lastError}</p>
      )}
      {reading || !report ? (
        <div className="rounded-xl border border-line bg-panel p-6 text-ink-2">
          <p className="font-medium text-ink">Reading up to 16 months of data from Google</p>
          <p className="mt-1">You can leave this page. Waiting on you says when the report is ready.</p>
        </div>
      ) : tab === "overview" ? (
        <Overview
          report={report}
          ai={<NamedByAiTile ai={view.ai} report={aiReport} onConnect={() => onStep(view.ai?.canAsk ? "questions" : "ai")} tile={(props) => <Tile {...props} />} />}
          fixes={<TopFixes base={base} stamp={`${lastSuccess}-${aiRun}`} onAll={() => onTab("fixes")} onProblem={onProblem} />}
        />
      ) : (
        <GoogleTab report={report} inspectionError={view.inspectionError} />
      )}
    </div>
  );
}

function Tile({ label, value, note, good }: { label: string; value: string; note: ReactNode; good?: boolean | null }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <p className="text-ink-3">{label}</p>
      <p className="mt-1 text-[24px] font-semibold tracking-tight text-ink">{value}</p>
      <p className={`mt-1 text-[12px] font-medium ${good === true ? "text-run-ink" : good === false ? "text-fail-ink" : "text-ink-3"}`}>{note}</p>
    </div>
  );
}

/** How the average position moved: a smaller number is better, as 1 is the top of Google's results. */
function positionWords(now: number, before: number | null): string {
  if (before === null) return "";
  const moved = before - now;
  if (Math.abs(moved) < 0.05) return "No change";
  return `${moved > 0 ? "Better" : "Worse"} by ${Math.abs(moved).toFixed(1)} than the week before`;
}

function Overview({ report, ai, fixes }: { report: Report; ai: ReactNode; fixes: ReactNode }) {
  const week = report.week;
  const before = report.weekBefore;
  if (!week) return <p className="text-ink-3">Google has no numbers for this site yet.</p>;
  const clicks = change(week.clicks, before?.clicks ?? 0);
  const shown = change(week.impressions, before?.impressions ?? 0);
  const position = before ? change(week.position, before.position, "less") : { words: "", good: null };
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Clicks, last 7 days" value={number(week.clicks)} note={clicks.words} good={clicks.good} />
        <Tile label="Times shown in Google" value={number(week.impressions)} note={shown.words} good={shown.good} />
        <Tile label="Average position" value={week.position.toFixed(1)} note={positionWords(week.position, before?.position ?? null)} good={position.good} />
        {ai}
      </div>
      {fixes}
    </div>
  );
}

/** Daily clicks as bars, drawn without a chart library: one bar for each day, the highest day at full height. */
function ClicksChart({ days }: { days: Report["days"] }) {
  if (days.length === 0) return null;
  const highest = Math.max(1, ...days.map((day) => day.clicks));
  const width = 100 / days.length;
  return (
    <figure className="rounded-xl border border-line bg-panel p-4">
      <figcaption className="mb-2 text-ink-3">Clicks each day</figcaption>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label={`Clicks each day from ${days[0]!.day} to ${days[days.length - 1]!.day}`}>
        {days.map((day, index) => {
          const height = (day.clicks / highest) * 38;
          return (
            <rect key={day.day} x={index * width + width * 0.1} y={40 - height} width={width * 0.8} height={height} fill="var(--color-ws-teal)">
              <title>{`${day.day}: ${number(day.clicks)} clicks`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-ink-3">
        <span>{days[0]!.day}</span>
        <span>{days[days.length - 1]!.day}</span>
      </div>
    </figure>
  );
}

function RowsTable({ title, rows, keyLabel, name = (key) => key, empty = "None in the last 4 full weeks." }: { title: string; rows: Row[]; keyLabel: string; name?: (key: string) => string; empty?: string }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-ink-3">{empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-panel">
          <table className="w-full text-left">
            <thead className="text-ink-3">
              <tr className="border-b border-line">
                <th className="px-4 py-2 font-medium">{keyLabel}</th>
                <th className="px-3 py-2 text-right font-medium">Clicks</th>
                <th className="px-3 py-2 text-right font-medium">Shown</th>
                <th className="px-3 py-2 text-right font-medium">Click rate</th>
                <th className="px-3 py-2 text-right font-medium">Position</th>
                <th className="px-4 py-2 text-right font-medium">4 weeks before</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b border-line last:border-0">
                  <td className="max-w-[22rem] truncate px-4 py-2 text-ink" title={row.key}>
                    {name(row.key)}
                  </td>
                  <td className="px-3 py-2 text-right">{number(row.clicks)}</td>
                  <td className="px-3 py-2 text-right">{number(row.impressions)}</td>
                  <td className="px-3 py-2 text-right">{percent(row.ctr)}</td>
                  <td className="px-3 py-2 text-right">{row.position.toFixed(1)}</td>
                  <td className="px-4 py-2 text-right text-ink-3">{number(row.clicksBefore)} clicks</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

type Kind = "queries" | "pages" | "countries" | "devices";

const KINDS: { id: Kind; label: string; title: string; key: string; name?: (key: string) => string }[] = [
  { id: "queries", label: "Searches", title: "Top searches, last 4 full weeks", key: "Search" },
  { id: "pages", label: "Pages", title: "Top pages, last 4 full weeks", key: "Page" },
  { id: "countries", label: "Countries", title: "Countries, last 4 full weeks", key: "Country", name: countryName },
  { id: "devices", label: "Devices", title: "Devices, last 4 full weeks", key: "Device", name: deviceName },
];

/**
 * The Google tab: clicks each day, then one table at a time, of searches, pages, countries or devices, with a field
 * that keeps only the rows whose words hold what the person types. Under it, the pages that Google does not show.
 */
function GoogleTab({ report, inspectionError }: { report: Report; inspectionError: string | null }) {
  const [kind, setKind] = useState<Kind>("queries");
  const [words, setWords] = useState("");
  const chosen = KINDS.find((each) => each.id === kind)!;
  const wanted = words.trim().toLowerCase();
  const rows = report[kind].filter((row) => wanted === "" || `${row.key} ${chosen.name?.(row.key) ?? ""}`.toLowerCase().includes(wanted));
  return (
    <div className="space-y-5">
      <ClicksChart days={report.days} />
      <div className="flex flex-wrap items-center gap-2">
        <span role="tablist" aria-label="What to show" className="flex gap-1">
          {KINDS.map((each) => (
            <button
              key={each.id}
              role="tab"
              aria-selected={kind === each.id}
              className={`rounded-md px-2.5 py-1 ${kind === each.id ? "bg-hover font-medium text-ink" : "text-ink-2 hover:text-ink"}`}
              onClick={() => setKind(each.id)}
            >
              {each.label}
            </button>
          ))}
        </span>
        <input className={`${FIELD} ml-auto w-56`} value={words} placeholder="Filter by words" aria-label="Filter by words" onChange={(event) => setWords(event.target.value)} />
      </div>
      <RowsTable
        title={chosen.title}
        rows={rows}
        keyLabel={chosen.key}
        name={chosen.name}
        empty={wanted ? `No row holds "${words.trim()}".` : "None in the last 4 full weeks."}
      />
      <RowsTable
        title="Closest to Google's first page"
        rows={report.nearFirstPage}
        keyLabel="Search"
        empty="No search is at positions 8 to 20 in the last 4 full weeks."
      />
      <IndexingProblems indexing={report.indexing} error={inspectionError} />
    </div>
  );
}

/** The pages that Google's URL Inspection says are not in Google's results, each with Google's reason. */
function IndexingProblems({ indexing, error }: { indexing: Report["indexing"]; error: string | null }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[15px] font-semibold text-ink">Pages Google does not show</h3>
      {error && <p className="rounded-lg bg-fail-soft px-3 py-2 text-fail-ink">The last check of your pages failed: {error}</p>}
      {indexing.checked === 0 ? (
        <p className="text-ink-3">After each reading, Visibility asks Google about up to 50 pages from your sitemaps and your top pages.</p>
      ) : indexing.problems.length === 0 ? (
        <p className="text-ink-3">Google shows all {number(indexing.checked)} pages that Visibility checked.</p>
      ) : (
        <>
          <p className="text-ink-3">
            Visibility checked {number(indexing.checked)} pages. Google does not show these {number(indexing.problems.length)} in its results, for the reason Google gives.
          </p>
          <ul className="divide-y divide-line rounded-xl border border-line bg-panel">
            {indexing.problems.map((problem) => (
              <li key={problem.page} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate font-medium text-ink" title={problem.page}>
                  {problem.page}
                </span>
                <span className="text-ink-2">{problem.coverage || "Google gives no reason"}</span>
                {problem.link && (
                  <a className="font-medium text-[var(--color-focus)] underline-offset-2 hover:underline" href={problem.link} target="_blank" rel="noreferrer">
                    See why
                  </a>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Each setup step has a section here, so that the person can change it later. */
function SettingsTab({
  view,
  base,
  owner,
  onChange,
  onReload,
  onStep,
  onProblem,
}: {
  view: View;
  base: string;
  owner: boolean;
  onChange: (next: View) => void;
  onReload: () => Promise<void>;
  onStep: (step: Step) => void;
  onProblem: (words: string) => void;
}) {
  const [time, setTime] = useState(view.refresh.time);
  const [reportDay, setReportDay] = useState(view.schedule.report.day);
  const [reportTime, setReportTime] = useState(view.schedule.report.time);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<View>) => {
    setBusy(true);
    try {
      onChange(await work());
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const section = (title: string, body: ReactNode) => (
    <section className="space-y-2 rounded-xl border border-line bg-panel p-4">
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      {body}
    </section>
  );
  return (
    <div className="space-y-4">
      {section(
        "Site and brand",
        <>
          <p className="text-ink-2">Sites: {view.sites.map((site) => site.label).join(", ") || "none"}.</p>
          <p className="text-ink-2">Brand: {view.brand ? view.brand.name : "not described yet"}.</p>
          <div className="flex gap-2">
            {owner && (
              <Button variant="plain" onClick={() => onStep("sites")}>
                Change the sites
              </Button>
            )}
            <Button variant="plain" onClick={() => onStep("brand")}>
              Change the brand
            </Button>
          </div>
        </>,
      )}
      {section(
        "Google",
        <>
          <p className="text-ink-2">{view.google.connected ? "Google Search Console is connected, to read only." : "Google Search Console is not connected."}</p>
          {owner &&
            (view.google.connected ? (
              <ConfirmButton
                confirmLabel="Disconnect"
                question="Google ends the sign-in, and Visibility deletes every number it kept for this workspace."
                onConfirm={() => void run(() => call<View>("DELETE", `${base}/connect`))}
              >
                Disconnect
              </ConfirmButton>
            ) : (
              <Button variant="primary" onClick={() => onStep("connect")}>
                Connect Google Search Console
              </Button>
            ))}
        </>,
      )}
      {view.ai &&
        section(
          "AI assistants",
          <AiSettings ai={view.ai} base={base} owner={owner} onChange={() => void onReload()} onStep={onStep} onProblem={onProblem} />,
        )}
      {section("Drafts", <DraftLimits base={base} owner={owner} onProblem={onProblem} />)}
      {section("Where posts go", <PublishSettings base={base} groupId={decodeURIComponent(base.split("/")[3] ?? "")} owner={owner} onProblem={onProblem} />)}
      {section(
        "Schedule",
        <>
          <VisibilityJobs groupId={decodeURIComponent(base.split("/")[3] ?? "")} jobIds={view.jobIds} />
          <p className="font-medium text-ink">Read new Google data</p>
          <p className="text-ink-2">
            Visibility reads new numbers from Google every day at this time.
            {view.refresh.lastSuccessAt ? ` Last read: ${when(view.refresh.lastSuccessAt)}.` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input type="time" className={`${FIELD} w-36`} value={time} aria-label="Time to read new numbers" onChange={(event) => setTime(event.target.value)} />
            <Button variant="plain" disabled={busy || time === view.refresh.time} onClick={() => void run(() => call<View>("PUT", `${base}/settings`, { refreshTime: time }))}>
              Save the time
            </Button>
            <Button variant="quiet" disabled={busy || view.refresh.running || !view.google.connected} onClick={() => void run(() => call<View>("POST", `${base}/refresh`))}>
              <RefreshCw size={14} /> Read now
            </Button>
          </div>
          <p className="pt-2 font-medium text-ink">Write the weekly report page</p>
          <p className="text-ink-2">Visibility writes the week's report as a page, inside the page "Visibility reports", on this day and at this time.</p>
          <div className="flex flex-wrap items-center gap-2">
            <select className={`${FIELD} w-44`} value={reportDay} aria-label="Day of the weekly report" onChange={(event) => setReportDay(Number(event.target.value))}>
              {WEEKDAYS.map((name, day) => (
                <option key={name} value={day}>
                  {name}
                </option>
              ))}
            </select>
            <input type="time" className={`${FIELD} w-36`} value={reportTime} aria-label="Time of the weekly report" onChange={(event) => setReportTime(event.target.value)} />
            <Button
              variant="plain"
              disabled={busy || (reportDay === view.schedule.report.day && reportTime === view.schedule.report.time)}
              onClick={() => void run(() => call<View>("PUT", `${base}/settings`, { reportDay, reportTime }))}
            >
              Save the day and time
            </Button>
          </div>
          <p className="pt-1 text-ink-3">
            Catervas does both by itself, without an agent or an AI model. Both also show on the workspace's Schedule
            {view.ai?.canAsk ? `, with asking the AI assistants (${view.ai.ask.words.toLowerCase()}), which is set under AI assistants` : ""}.
          </p>
        </>,
      )}
    </div>
  );
}

/** The ids of a workspace's jobs that belong to Visibility, read again when `stamp` changes; empty for null. */
export function useVisibilityJobIds(groupId: string | null, stamp: unknown): Set<string> {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    let current = true;
    if (groupId === null) return;
    void call<View>("GET", `/api/groups/${groupId}/visibility`).then(
      (seen) => current && setIds(seen.jobIds ?? []),
      () => current && setIds([]),
    );
    return () => {
      current = false;
    };
  }, [groupId, stamp]);
  return new Set(groupId === null ? [] : ids);
}

/**
 * The jobs that belong to Visibility (owner, 8 December 2026): those the agent made with create_visibility_job or gave
 * to Visibility. Each opens on the workspace's Schedule, where it is changed, switched and run.
 */
function VisibilityJobs({ groupId, jobIds }: { groupId: string; jobIds: string[] }) {
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const wanted = jobIds.join(",");
  useEffect(() => {
    let current = true;
    if (wanted === "") return;
    void store.groupJobs(groupId).then(
      (list) => current && setJobs(list),
      () => current && setJobs([]),
    );
    return () => {
      current = false;
    };
  }, [groupId, wanted]);
  const mine = jobIds.flatMap((id) => jobs?.find((job) => job.id === id) ?? []);
  return (
    <div className="space-y-1 pb-2">
      <p className="font-medium text-ink">Jobs of your agent</p>
      {jobIds.length === 0 ? (
        <p className="text-ink-2">No job belongs to Visibility yet. Ask the agent above to set up a daily or weekly job, and it shows here.</p>
      ) : jobs === null ? (
        <p className="text-ink-3">Reading the jobs…</p>
      ) : (
        <>
          <p className="text-ink-2">The agent runs these jobs for Visibility, and writes their drafts and notes here, under Fixes, Blog drafts and Links.</p>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {mine.map((job) => (
              <li key={job.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                <span className="min-w-0 basis-full font-medium sm:flex-1 sm:basis-auto">{job.name}</span>
                <span className="text-ink-2">{wakesWords(job.schedule, job.card, job.pullRequestComment, job.email)}</span>
                <span className="text-ink-3">{job.on ? "Switched on" : "Switched off"}</span>
                <Button variant="quiet" dense onClick={() => store.showJob(groupId, job.id)}>
                  Open
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const INVITE_CLOSED_KEY = "catervas.visibility.invite.closed";

/** The workspaces whose Overview card the person closed in this browser. */
function closedInvites(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(INVITE_CLOSED_KEY) ?? "[]") as unknown;
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/**
 * The card on a workspace's Overview that leads to Visibility (slide 3 of its design). It shows until a site is
 * chosen, or until the person closes it, which this browser remembers for the workspace.
 */
export function VisibilityInvite({ group }: { group: GroupView }) {
  const [closed, setClosed] = useState(() => closedInvites().includes(group.id));
  const [setUp, setSetUp] = useState<boolean | null>(null);
  useEffect(() => {
    if (closed) return;
    let current = true;
    setSetUp(null);
    void call<View>("GET", `/api/groups/${group.id}/visibility`).then(
      (view) => current && setSetUp(view.sites.length > 0),
      // A person who may not open Visibility, or a host without it, sees no card.
      () => current && setSetUp(true),
    );
    return () => {
      current = false;
    };
  }, [group.id, closed]);
  if (closed || setUp !== false) return null;
  const close = () => {
    try {
      localStorage.setItem(INVITE_CLOSED_KEY, JSON.stringify([...new Set([...closedInvites(), group.id])]));
    } catch {
      // Closed for this visit only.
    }
    setClosed(true);
  };
  return (
    <section aria-label="Visibility" className="relative flex flex-wrap items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-[13px]">
      <VisibilitySymbol size={28} />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-ink">See how Google and AI assistants find your site</span>
        <span className="block text-ink-3">Visibility reads your site's numbers from Google Search Console, and changes nothing there.</span>
      </span>
      <Button variant="primary" onClick={() => store.showGroup(group.id, "visibility")}>
        Open Visibility
      </Button>
      <button aria-label="Close this card" title="Close this card" className="rounded-md p-1 text-ink-3 hover:bg-hover hover:text-ink" onClick={close}>
        <X size={16} />
      </button>
    </section>
  );
}

/**
 * The two pieces of work Catervas does for Visibility by itself, for the workspace's Schedule: the daily reading and
 * the weekly report. They are not jobs, because they need no agent and no AI model, so they have no switch and no
 * editor there; Change opens Visibility's Settings. Nothing shows until a site is chosen.
 */
export function VisibilityTimers({ group }: { group: GroupView }) {
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    let current = true;
    void call<View>("GET", `/api/groups/${group.id}/visibility`).then(
      (seen) => current && setView(seen),
      () => current && setView(null),
    );
    return () => {
      current = false;
    };
  }, [group.id]);
  const aiOn = view?.ai?.connected === true && view.ai.questions.length > 0;
  if (!view || (view.sites.length === 0 && !aiOn)) return null;
  const rows: { name: string; timer: Timer; last: string }[] = [
    ...(view.sites.length > 0
      ? [
          {
            name: "Read new Google data",
            timer: view.schedule.read,
            last: view.refresh.lastError ? "Failed" : view.refresh.lastSuccessAt ? when(view.refresh.lastSuccessAt) : "Not yet",
          },
        ]
      : []),
    ...(aiOn ? [{ name: "Ask the AI assistants", timer: view.ai!.ask, last: view.ai!.stopped ? "Stopped" : view.ai!.lastRunAt ? when(view.ai!.lastRunAt) : "Not yet" }] : []),
    { name: "Write the weekly report page", timer: view.schedule.report, last: "" },
  ];
  return (
    <section aria-labelledby="visibility-timers" className="space-y-2">
      <div>
        <h3 id="visibility-timers" className="flex items-center gap-2 text-[14px] font-semibold">
          <VisibilitySymbol size={16} /> Visibility
        </h3>
        <p className="text-[12px] text-ink-3">Work that Catervas does by itself for Visibility, without an agent. Asking AI assistants uses your own OpenRouter account.</p>
      </div>
      <ul className="panel divide-y divide-line text-[13px]">
        {rows.map((row) => (
          <li key={row.name} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
            <span className="min-w-0 flex-1 font-medium">{row.name}</span>
            <span className="text-ink-2">{row.timer.words}</span>
            <span className="text-ink-3">{row.timer.nextWake ? `Next: ${when(row.timer.nextWake)}` : ""}</span>
            {row.last && <span className="text-ink-3">Last: {row.last}</span>}
            <Button variant="quiet" dense onClick={() => openVisibilitySettings(group.id)}>
              Change
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
