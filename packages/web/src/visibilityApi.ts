/** One call to the daemon for Visibility's screens: the answer, or an error with the daemon's plain words. */
export async function call<T>(method: string, route: string, body?: unknown): Promise<T> {
  const response = await fetch(route, { method, headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => undefined);
  if (!response.ok) throw new Error(data?.error ?? "Something went wrong.");
  return data as T;
}

export const when = (at: number) => new Date(at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const dollars = (value: number) => `US$ ${value.toFixed(2)}`;

export interface AiQuestion {
  id: string;
  text: string;
  kind: "buying" | "comparing" | "brand" | "learning";
}

export interface AiView {
  /** Whether OpenRouter is connected. */
  connected: boolean;
  claude: { available: boolean; agent: string | null; reason: string | null; chosen: boolean };
  /** Whether a run can ask anything: OpenRouter, or Claude through the workspace's agent. */
  canAsk: boolean;
  keyWay: "sign-in" | "pasted" | null;
  models: string[];
  monthlyLimit: number;
  spentThisMonth: number;
  ask: { days: number[]; time: string; words: string; nextWake: number | null; day: number };
  running: boolean;
  progress: { answered: number; expected: number } | null;
  lastRunAt: number | null;
  lastError: string | null;
  stopped: "limit" | "credits" | "key" | "busy" | null;
  questions: AiQuestion[];
}

export interface AiAnswer {
  model: string;
  askedAt: number;
  text: string;
  citations: { url: string; title: string }[];
  named: string[];
  competitors: string[];
  linked: boolean;
  recommends: string[] | null;
  cost: number;
}

export interface AiReport {
  weeks: string[];
  week: string | null;
  rate: number | null;
  rateBefore: number | null;
  answers: number;
  competitors: { name: string; answers: number }[];
  questions: (AiQuestion & { answers: AiAnswer[]; history: { week: string; named: number; of: number }[] })[];
}

/** The four makers of slide 10, with the model Visibility asks for each at first. */
export const MAKERS: { id: string; name: string; model: string }[] = [
  { id: "openai", name: "OpenAI", model: "openai/gpt-chat-latest" },
  { id: "google", name: "Google", model: "google/gemini-3.8-flash" },
  { id: "anthropic", name: "Anthropic", model: "anthropic/claude-sonnet-5.5" },
  { id: "perplexity", name: "Perplexity", model: "perplexity/sonar" },
];

/** Claude through the workspace's own agent, as the service names it among the models. */
export const CLAUDE_AGENT = "agent:claude-code";

/** A model's name in plain words, such as "OpenAI, gpt-chat-latest". */
export function modelName(model: string): string {
  if (model === CLAUDE_AGENT) return "Claude, through your agent";
  // Claude's answers carry the model the agent used, such as "agent:claude-code:haiku".
  if (model.startsWith(`${CLAUDE_AGENT}:`)) return `Claude (${model.slice(CLAUDE_AGENT.length + 1)}), through your agent`;
  const [maker, name] = model.split("/", 2);
  const known = MAKERS.find((each) => each.id === maker);
  return `${known?.name ?? maker}, ${name ?? model}`;
}

export const KIND_WORDS: Record<AiQuestion["kind"], string> = { buying: "Buying", comparing: "Comparing", brand: "About the brand", learning: "Learning" };
