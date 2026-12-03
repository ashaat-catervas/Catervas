import type { AgentView } from "@catervas/daemon";

/**
 * Where agents sleep to save cost, as in the cloud, an agent that is not running is usually asleep, not switched
 * off. A message wakes it. The cloud host marks such agents with `asleep`; on a person's own computer the field is
 * missing and nothing here changes what the dashboard does.
 */
export function sleepsWhenIdle(agent: Pick<AgentView, "asleep">): boolean {
  return agent.asleep !== undefined;
}

/** Whether a message can be written to the agent now: it is running, or it sleeps and the message wakes it. */
export function canWrite(agent: Pick<AgentView, "state" | "asleep">): boolean {
  return agent.state === "running" || (sleepsWhenIdle(agent) && agent.state !== "error");
}

/** What the page says in place of a conversation for an agent that sleeps, or null when it is awake or does not sleep. */
export function sleepNotice(agent: Pick<AgentView, "name" | "state" | "asleep" | "waiting">): string | null {
  if (!sleepsWhenIdle(agent)) return null;
  if (agent.state === "starting" || agent.state === "provisioning" || (agent.state === "stopped" && (agent.waiting ?? 0) > 0)) {
    return `${agent.name} is waking up. It will answer in a few seconds.`;
  }
  if (agent.state === "stopping") return `${agent.name} is going to sleep. A message wakes it up again.`;
  if (agent.state === "stopped") return `${agent.name} is asleep. Write a message below and it wakes up, which takes a few seconds.`;
  return null;
}

/** The word on the button that wakes an agent, and on the one that puts it to sleep; `null` keeps the usual words. */
export function wakeButtons(agent: Pick<AgentView, "asleep">): { wake: string; sleep: string } | null {
  return sleepsWhenIdle(agent) ? { wake: "Wake up", sleep: "Put to sleep" } : null;
}

/**
 * Whether the agent is between states, so that the buttons that start or stop it wait. Where agents sleep, the
 * moment a message has arrived and the container has not started yet counts too: the agent is already waking.
 */
export function isChanging(agent: Pick<AgentView, "state" | "asleep" | "waiting">): boolean {
  if (["starting", "stopping", "provisioning"].includes(agent.state)) return true;
  return sleepsWhenIdle(agent) && agent.state === "stopped" && (agent.waiting ?? 0) > 0;
}

/**
 * A wake the person has asked for in the cloud, kept by the page from the moment of the press. The cloud host only
 * answers a press of Wake up once the agent is awake, two or three seconds later, and says nothing in between, so
 * without this the button would look as if the press had not been taken.
 */
export interface Wake {
  /** When the press was taken, in milliseconds since 1970. */
  since: number;
  /** Why waking failed, in words fit to show, or null while it is still under way. */
  failed: string | null;
  /** Whether the agent had stopped with a problem when the press was taken, so that the problem is not taken as the answer. */
  fromProblem?: boolean;
}

/** How long a wake may take before the page says it is taking longer than usual. Usually it takes 2 to 5 seconds. */
export const SLOW_WAKE_MS = 15_000;

const shownAs = new WeakMap<AgentView, AgentView>();

/** The agent as the host last said it, under the waking shown in its place. */
export function asHostSaid(agent: AgentView): AgentView {
  return shownAs.get(agent) ?? agent;
}

/**
 * The agents as the page shows them: one that sleeps and is being woken shows as waking at once, before the host
 * says so. A wake ends once the host says the agent is running or stopped with a problem, and is dropped then,
 * as is the word on a failed one.
 * Agents on a person's own computer never sleep, so nothing here changes them.
 */
export function withWakes(agents: AgentView[], wakes: Record<string, Wake>): { agents: AgentView[]; wakes: Record<string, Wake> } {
  let kept = wakes;
  const shown = agents.map((each) => {
    const agent = asHostSaid(each);
    const wake = wakes[agent.id];
    if (!wake || !sleepsWhenIdle(agent)) return agent;
    if (agent.state === "running" || (agent.state === "error" && !wake.fromProblem)) {
      const { [agent.id]: _over, ...rest } = kept;
      kept = rest;
      return agent;
    }
    if (wake.failed !== null || !(agent.state === "stopped" || agent.state === "error")) return agent;
    const waking: AgentView = { ...agent, state: "starting" };
    shownAs.set(waking, agent);
    return waking;
  });
  for (const id of Object.keys(kept)) if (!agents.some((each) => asHostSaid(each).id === id)) {
    const { [id]: _gone, ...rest } = kept;
    kept = rest;
  }
  return { agents: shown, wakes: kept };
}

/** The sentence beside a wake in the cloud: under way, taking longer than usual, or failed with what to do. */
export function wakeWords(agentName: string, wake: Wake, now: number): { kind: "waking" | "slow" | "failed"; text: string } {
  if (wake.failed !== null) {
    const reason = wake.failed.trim().replace(/([^.!?])$/, "$1.");
    return { kind: "failed", text: `${agentName} could not be started in the cloud. ${reason} Press Wake up to try again.` };
  }
  if (now - wake.since >= SLOW_WAKE_MS) {
    return {
      kind: "slow",
      text: `Starting ${agentName} in the cloud is taking longer than usual. It is still starting, so there is no need to press again.`,
    };
  }
  return { kind: "waking", text: `Starting ${agentName} in the cloud. This takes a few seconds.` };
}
