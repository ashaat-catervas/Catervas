/*
 * What Visibility's sign-ins with OpenRouter and WordPress need from the Catervas they run in, beyond its address.
 *
 * On a person's own computer, Catervas keeps a sign-in under way in memory, and the browser comes back to an address
 * that names no workspace. In the cloud, a workspace's object may be put away while the person approves on the other
 * site, so the sign-in under way is kept in the workspace's sealed vault instead; and the browser comes back to an
 * address inside the workspace, so that the Worker knows which workspace's object to wake.
 */

/** Sign-ins under way, by their one-time state. */
export interface PendingStates<T> {
  get(state: string): T | undefined;
  set(state: string, value: T): void;
  delete(state: string): void;
  entries(): Iterable<[string, T]>;
}

/** Sign-ins under way kept in memory, as on a person's own computer. */
export function memoryStates<T>(): PendingStates<T> {
  const kept = new Map<string, T>();
  return {
    get: (state) => kept.get(state),
    set: (state, value) => void kept.set(state, value),
    delete: (state) => void kept.delete(state),
    entries: () => [...kept.entries()],
  };
}

export interface VisibilitySignInHost<T> {
  /** Where sign-ins under way are kept. Left out, in memory. */
  pending?: PendingStates<T>;
  /** The address the other site sends the browser back to. Left out, Catervas's own address with no workspace in it. */
  backUrl?: (groupId: string, state: string) => string;
  /**
   * False where the other site must not send the browser back with a secret in the address: WordPress puts the new
   * application password there, and Catervas Cloud's request log keeps whole addresses. The person pastes one instead.
   */
  browserSignIn?: boolean;
}
