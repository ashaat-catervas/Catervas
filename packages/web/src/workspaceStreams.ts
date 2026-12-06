/**
 * The live connections of a host that keeps one for each workspace, as the cloud host does, in place of the single
 * connection of a Catervas on a person's own computer. These are the parts that need no browser, kept here so that
 * they can be tested by themselves; the store opens and closes the connections.
 */

/** How often an open connection is sent "ping", so that nothing on the way closes it for being quiet. */
export const PING_MS = 30_000;

/** After this many failed tries in a row, the dashboard reads its workspaces again, in case this one has gone. */
export const TRIES_BEFORE_CHECK = 3;

/** The code the cloud host closes a connection with when its person is no longer in the workspace. */
export const NO_LONGER_A_MEMBER = 4003;

/**
 * The workspaces after a connection sent the latest view of some of them. A workspace's connection sends only its
 * own workspace, so the others are kept as they were, in their order, and one not held yet is added at the end.
 */
export function mergeGroups<T extends { id: string }>(held: T[], incoming: T[]): T[] {
  const fresh = new Map(incoming.map((group) => [group.id, group]));
  const merged = held.map((group) => fresh.get(group.id) ?? group);
  for (const group of incoming) if (!held.some((each) => each.id === group.id)) merged.push(group);
  return merged;
}

/** Which connections to open and which to close, for the workspaces the person is in now. */
export function streamsToChange(open: Iterable<string>, wanted: Iterable<string>): { toOpen: string[]; toClose: string[] } {
  const have = new Set(open);
  const want = new Set(wanted);
  return { toOpen: [...want].filter((id) => !have.has(id)), toClose: [...have].filter((id) => !want.has(id)) };
}

/**
 * Whether the dashboard says it lost the connection: while any workspace's connection cannot be opened. One that
 * was open and closed is tried again at once, quietly, as on a person's own computer, so it does not count until a
 * try of its own fails.
 */
export function anyLost(streams: Iterable<{ failing: boolean }>): boolean {
  for (const stream of streams) if (stream.failing) return true;
  return false;
}

/**
 * What to do with one of an agent's events that came over its workspace's connection (scaling study, step 3):
 * - "queue" while the events after the last one held are being read, to apply after them;
 * - "fill" when it is not the next one after the last held, because one before it is missing: the missing ones are
 *   read first, and it is applied after them;
 * - "apply" when it is the next one, or one already held, which the dashboard leaves out.
 * An event applied out of order would hide those before it for good, because the dashboard drops any event with a
 * number below the last one it holds.
 */
export function liveEventStep(held: number, seq: number, filling: boolean): "queue" | "fill" | "apply" {
  if (filling) return "queue";
  return seq > held + 1 ? "fill" : "apply";
}
