/** Where an agent runs: on this computer, or in a container of its own. */
export type Where = "local" | "docker";

/**
 * Where a new agent runs when nobody chose: in a container, which Catervas recommends (owner's decision of
 * 26 November 2026), wherever the agent program can run in one and Docker is running; otherwise on this computer.
 * A person who chose "On this computer" last time keeps that.
 */
export function suggestedWhere(canContainer: boolean, last: Where | null): Where {
  if (last === "local" || !canContainer) return "local";
  return "docker";
}
