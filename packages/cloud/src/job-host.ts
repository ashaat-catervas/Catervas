import { nextWake, type PermissionOption } from "@catervas/core";
import { CatervasError } from "../../daemon/src/errors.js";
import type { JobHost } from "../../daemon/src/job-runs.js";
import type { AgentRecord, Store } from "../../daemon/src/store.js";
import type { Wakeups, WakeupsFor } from "../../daemon/src/wakeups.js";
import type { CloudConnector } from "./agent-connections.js";
import type { AgentMirror } from "./agents-door.js";
import { cloudLentSkills } from "./ecosystems.js";
import type { AgentObject } from "./agent-object.js";
import { newTurnId, trace } from "./trace.js";

/**
 * What the daemon's job runner asks of the agents that run jobs, answered for agents in the cloud. What must be
 * answered at once (who the agent is, whether it is busy, whether a question is still open) comes from the copy of
 * each agent's state that its object keeps in the workspace's object. What changes an agent (waking it, opening a
 * conversation, giving it a step, putting a question to a person) is a call to the agent's own object, which wakes
 * the agent's container when it needs to.
 *
 * A sleeping agent is told to the runner as stopped, so a run wakes it and puts it to sleep again when it ends,
 * as a self-hosted Catervas starts an agent for a run and stops it again afterwards.
 */
/** A connector one conversation of a run is lent, with the keys the job holds for it. */
export type LentConnector = { connector: CloudConnector; env?: Record<string, string> };

/**
 * A job's own model, connectors and skills reach its run's conversation here as on a person's own computer: the
 * conversation opens with the job's model and with the job's connectors on top of the agent's, which the agent's
 * object keeps for that conversation alone. The skills are the ready-made ones the agent's computer has, named in
 * the run's first message with where each is; nothing is copied, so nothing is taken back.
 */
export function cloudJobHost(
  read: () => Record<string, AgentMirror>,
  agents: DurableObjectNamespace<AgentObject> | undefined,
  waitUntil: (work: Promise<unknown>) => void,
  lend: (jobId: string, names: string[]) => Promise<LentConnector[]> = async () => [],
): JobHost {
  const stub = (agentId: string) => {
    if (!agents) throw new CatervasError(503, "This deployment has no agents, so it cannot run jobs.");
    return agents.get(agents.idFromName(agentId));
  };
  const later = (work: () => Promise<unknown>) => waitUntil(work().catch((error) => console.error(JSON.stringify({ jobs: "agent-call-failed", message: String(error) }))));
  return {
    agent: (agentId) => {
      const mirror = read()[agentId];
      if (!mirror) return null;
      return { spec: { id: mirror.id, name: mirror.name, harness: mirror.harness, jobsOnly: mirror.jobsOnly === true }, state: mirror.asleep ? "stopped" : mirror.state, stoppedBy: null, epoch: 0 } as unknown as AgentRecord;
    },
    members: () => Object.values(read()).map((mirror) => mirror.id),
    efforts: () => null,
    start: async (agentId) => {
      const answer = await stub(agentId).wakeForCatervas();
      if ("refused" in answer) throw new CatervasError(answer.refused.status, answer.refused.message);
    },
    stop: async (agentId) => stub(agentId).sleepNow(),
    // A container started before it had Catervas's own tools sleeps and wakes with them.
    restart: async (agentId) => stub(agentId).restartWithTools(),
    hasJobsTool: (agentId) => read()[agentId]?.jobsTools === true,
    settled: async () => undefined,
    unsettled: () => false,
    restarting: () => false,
    busy: (agentId) => read()[agentId]?.busy ?? [],
    // An agent here sleeps while it waits for a person, with the request still open; the answer wakes it.
    waitsForPerson: (agentId, sessionId) => read()[agentId]?.askingIn?.includes(sessionId) ?? false,
    newSession: async (agentId, choices) => {
      const connectors = choices?.connectors ? await lend(choices.connectors.jobId, choices.connectors.names) : [];
      return stub(agentId).openSession({ ...(choices?.model && { model: choices.model }), ...(connectors.length > 0 && { connectors }) });
    },
    lendSkills: (_agentId, _runId, names) => cloudLentSkills(names),
    titleSession: (agentId, sessionId, title) => later(() => stub(agentId).titleSession(sessionId, title)),
    prompt: async (agentId, sessionId, text) => {
      const turn = newTurnId();
      trace("workspace", "job step", { turn, agent: agentId, session: sessionId });
      const answer = await stub(agentId).promptFromCatervas(sessionId, text, [], turn);
      if ("refused" in answer) throw new CatervasError(answer.refused.status, answer.refused.message);
    },
    endTurn: async (agentId, sessionId) => stub(agentId).cancelTurn(sessionId),
    say: (agentId, sessionId, message) => later(() => stub(agentId).say(sessionId, message)),
    ask: (agentId, sessionId, id, question, options: PermissionOption[]) =>
      later(() => stub(agentId).askPerson({ id, sessionId, question, kind: "other", options })),
    asking: (agentId, id) => read()[agentId]?.questions?.includes(id) ?? false,
    closeQuestion: (agentId, _sessionId, id, choice) => later(() => stub(agentId).closeQuestion(id, choice)),
    // The agent's own object allows finish_step itself, so there is nothing left for the runner to answer.
    resolvePermission: async () => undefined,
    toolName: () => null,
  };
}

/** The soonest time, after `now`, that a switched-on job of the store wakes up, or null when none will. */
export function soonestJobWake(store: Store, now: number): number | null {
  let soonest: number | null = null;
  for (const job of store.listJobs()) {
    if (!job.enabled) continue;
    const schedule = job.workflow.steps.find((step) => step.kind === "wake")?.schedule;
    const at = schedule ? nextWake(schedule, new Date(now))?.getTime() : undefined;
    if (at !== undefined && (soonest === null || at < soonest)) soonest = at;
  }
  return soonest;
}

/**
 * The job runner's wake-ups, with its clock set to the next time a job wakes up instead of every half minute. On
 * Node the runner looks at the clock every 30 seconds; an object woken that often by its alarm would never be put
 * away, and each waking is paid for. A wake-up of a run (its time limit, its wait for a busy agent) is kept as the
 * runner asked. `again` sets the clock afresh, after a job was made, changed or switched.
 */
export function jobClock(base: WakeupsFor, store: () => Store): { wakeupsFor: WakeupsFor; again: () => void } {
  let made: { wakeups: Wakeups; now: () => number } | null = null;
  const setTick = () => {
    if (!made) return;
    const now = made.now();
    const next = soonestJobWake(store(), now);
    // A second after the minute, so that the job's wake-up has come when the clock is looked at.
    if (next === null) made.wakeups.clear("tick");
    else made.wakeups.set("tick", Math.max(next + 1_000, now + 1_000));
  };
  const wakeupsFor: WakeupsFor = (scope, onWake, now) => {
    const inner = base(scope, onWake, now);
    if (scope !== "jobs") return inner;
    made = { wakeups: inner, now };
    return {
      set: (key, at) => (key === "tick" ? setTick() : inner.set(key, at)),
      clear: (key) => inner.clear(key),
      has: (key) => inner.has(key),
      keys: () => inner.keys(),
      start: () => inner.start(),
      close: () => inner.close(),
    };
  };
  return { wakeupsFor, again: setTick };
}
