import type { AgentView, HarnessView } from "@catervas/daemon";

/** The agent programs a new workspace's agent can use here: those installed and supported, in Catervas's order. */
export function workspacePrograms(harnesses: HarnessView[]): HarnessView[] {
  return harnesses.filter((harness) => harness.installed && harness.supported);
}

/**
 * The program offered first for a new workspace's agent: the one of the person's most recent agent they talk to, as the
 * service would choose when asked nothing, or else Goose, the default agent program, or else the first program that can be used. Null when
 * no program can be used here.
 */
export function defaultWorkspaceProgram(agents: Pick<AgentView, "harness" | "jobsOnly" | "createdAt">[], harnesses: HarnessView[]): string | null {
  const usable = workspacePrograms(harnesses);
  const ids = new Set(usable.map((harness) => harness.id));
  const latest = agents
    .filter((agent) => !agent.jobsOnly)
    .reduce<Pick<AgentView, "harness" | "createdAt"> | null>((last, agent) => (last === null || agent.createdAt >= last.createdAt ? agent : last), null);
  if (latest && ids.has(latest.harness.id)) return latest.harness.id;
  if (ids.has("goose")) return "goose";
  return usable[0]?.id ?? null;
}

/** What the program choice holds: a program's id, or "none" for a workspace made without an agent for now. */
export const NO_AGENT = "none";
