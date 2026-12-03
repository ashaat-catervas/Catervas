/**
 * One id for each turn of an agent, so that a turn can be followed in the logs from the call that began it to the
 * reply's end: the Worker that took the person's message, the agent's object that woke the container and gave it
 * the message, the proxy that passed the container's calls on, the workspace's object that counted what they used,
 * and the box program inside the container. Each writes one line of JSON to the log with the same `turn`.
 *
 * A turn begun by a person's message gets its id from the Worker; one begun by a notice from Catervas or a job's step gets
 * it from the workspace's object. The ids are made up here and name nothing: no person, text or key is logged.
 */

/** The header that carries a turn's id from the Worker to the agent's object. Never taken from the caller. */
export const TURN_HEADER = "x-catervas-turn";

/** A new turn id. */
export function newTurnId(): string {
  return `trn_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

/** A turn id as given, checked: Catervas's own form only, so that nothing else reaches the logs. */
export function turnIdFrom(value: unknown): string | null {
  return typeof value === "string" && /^trn_[0-9a-f]{16}$/.test(value) ? value : null;
}

/** Write one line for the logs: where it was written, what happened, and the ids it concerns. */
export function trace(where: "worker" | "agent" | "proxy" | "workspace", what: string, fields: Record<string, unknown>): void {
  console.log(JSON.stringify({ catervas: where, what, ...fields }));
}
