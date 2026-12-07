import type { AgentSpec } from "@catervas/core";
import { GitHub } from "../../daemon/src/github.js";
import { chatAgentOf } from "../../daemon/src/notices.js";
import type { ConnectorSignIn } from "../../daemon/src/oauth.js";
import type { Secrets } from "../../daemon/src/vault.js";
import { Visibility } from "../../daemon/src/visibility.js";
import { OPENROUTER_URL, VisibilityAi, type OpenRouterSignIn } from "../../daemon/src/visibility-ai.js";
import { VisibilityDrafts } from "../../daemon/src/visibility-drafts.js";
import type { PendingStates } from "../../daemon/src/visibility-host.js";
import { VisibilityWordPress } from "../../daemon/src/visibility-wordpress.js";
import type { Workspace } from "./workspace.js";

/*
 * Visibility in the cloud (owner, 6 December 2026: "take them to production"): the daemon's own Visibility, with its
 * fixes, drafts, AI answers and publishing, over the workspace object's store, vault and sign-ins.
 *
 * What differs from a person's own computer:
 * - An OpenRouter sign-in under way is kept sealed in the workspace's vault, because the object may be put away while
 *   the person approves on OpenRouter; and the browser comes back to an address inside the workspace, so that the
 *   Worker knows which object to wake. WordPress is connected by pasting an application password only.
 * - Google's Search Console is signed in through Catervas's sign-in relay only: the cloud offers no apps of a
 *   person's own.
 * - Publish as a pull request goes through the workspace's own GitHub sign-in (the GitHub button at the top).
 * - The route to Claude through the workspace's agent is not offered: an agent in the cloud runs in its own computer,
 *   and the daemon's plain conversations are not built there.
 * - There are no timers: the workspace object's alarm calls `tick` (see `VISIBILITY_TICK_MS`).
 */

/** How often a workspace that uses Visibility wakes to look whether a reading, a report or a question is due. */
export const VISIBILITY_TICK_MS = 10 * 60_000;

/** The one account id Visibility's publisher names, for the workspace's own GitHub sign-in. */
const WORKSPACE_ACCOUNT = "workspace";

export interface CloudVisibilityHost {
  workspace: Workspace;
  /** The workspace's agents, oldest first. */
  members: () => AgentSpec[];
  /** The workspace's sealed vault, read and written at once. */
  secrets: Secrets;
  /** The workspace's own sign-ins to services, through Catervas's sign-in relay. */
  signIn: ConnectorSignIn;
  /** The address people reach this Catervas at, such as https://app.catervas.com. */
  origin: () => string;
  /** Whether the workspace is signed in to GitHub, and the repositories its agents may work on (none: every one). */
  gitHubAccount: () => { signedIn: boolean; repositories: string[] };
  /** The workspace's own GitHub sign-in, renewed first when GitHub is about to end it. */
  gitHubToken: () => Promise<string | undefined>;
  githubApi: string;
  githubWeb: string;
  /** OpenRouter's address; a stand-in in the tests. */
  openRouterUrl?: string;
  /** How the internet is reached; a stand-in in the tests. */
  send: typeof fetch;
}

/** Sign-ins under way, kept sealed in the workspace's vault under one prefix. */
function vaultStates<T extends { groupId: string }>(secrets: Secrets, prefix: string): PendingStates<T> {
  const index = `${prefix}index`;
  const states = (): string[] => {
    try {
      return JSON.parse(secrets.get(index) ?? "[]") as string[];
    } catch {
      return [];
    }
  };
  const keep = (list: string[]) => secrets.set(index, JSON.stringify(list.slice(-50)));
  return {
    get: (state) => {
      const kept = secrets.get(prefix + state);
      return kept ? (JSON.parse(kept) as T) : undefined;
    },
    set: (state, value) => {
      secrets.set(prefix + state, JSON.stringify(value));
      keep([...states().filter((each) => each !== state), state]);
    },
    delete: (state) => {
      secrets.removePrefix(prefix + state);
      keep(states().filter((each) => each !== state));
    },
    entries: () =>
      states().flatMap((state) => {
        const kept = secrets.get(prefix + state);
        return kept ? [[state, JSON.parse(kept) as T] as [string, T]] : [];
      }),
  };
}

/** The workspace's Visibility, made once its vault can be opened. */
export function cloudVisibility(host: CloudVisibilityHost): Visibility {
  const { workspace, secrets, send } = host;
  const store = workspace.store;
  const groupId = () => workspace.spec().id;
  const visibility = new Visibility(store, host.signIn, workspace.kanban, workspace.items, undefined, Date.now, send);

  // The workspace's GitHub sign-in, handed to the daemon's GitHub for each call under one fixed account id.
  const gitHub = async (): Promise<GitHub> => {
    const token = await host.gitHubToken();
    const kept = new Map<string, string>();
    if (token) kept.set(`account/${WORKSPACE_ACCOUNT}/token`, token);
    const vault: Secrets = {
      get: (name) => kept.get(name),
      has: (name) => kept.has(name),
      set: (name, value) => void kept.set(name, value),
      removePrefix: () => kept.clear(),
    };
    const accounts = { listAccounts: () => [], saveAccount: () => undefined, deleteAccount: () => undefined };
    return new GitHub({ clientId: null, webUrl: host.githubWeb, apiUrl: host.githubApi, fetch: send }, accounts, vault);
  };
  const back = (kind: string) => (id: string, state: string) =>
    `${host.origin()}/api/groups/${encodeURIComponent(id)}/visibility/${kind}/back/${encodeURIComponent(state)}`;
  // WordPress would send the browser back with the new application password in the address, which the cloud's
  // request log keeps, so in the cloud a person pastes an application password instead.
  const wordpress = new VisibilityWordPress(store, secrets, host.origin, Date.now, send, { browserSignIn: false });
  visibility.drafts = new VisibilityDrafts(
    store,
    workspace.items,
    workspace.kanban,
    (id) => visibility.fixes(id),
    () => {
      const agent = chatAgentOf(host.members());
      return agent ? { id: agent.id, name: agent.name } : null;
    },
    Date.now,
    {
      github: {
        openFilePullRequest: async (_account, repo, file) => (await gitHub()).openFilePullRequest(WORKSPACE_ACCOUNT, repo, file),
        pullRequestState: async (_account, repo, number) => (await gitHub()).pullRequestState(WORKSPACE_ACCOUNT, repo, number),
        repositories: async () => (await gitHub()).repositories(WORKSPACE_ACCOUNT),
      },
      accountOf: (id) => {
        const account = host.gitHubAccount();
        if (id !== groupId() || !account.signedIn) return null;
        return { accountId: WORKSPACE_ACCOUNT, repositories: account.repositories.length > 0 ? account.repositories : null };
      },
    },
    wordpress,
  );
  visibility.ai = new VisibilityAi(
    store,
    secrets,
    workspace.kanban,
    host.origin,
    (id) => visibility.brandOf(id),
    host.openRouterUrl ?? OPENROUTER_URL,
    Date.now,
    send,
    null,
    (id) => visibility.brandDocuments(id),
    { pending: vaultStates<OpenRouterSignIn>(secrets, "visibility-pending/openrouter/"), backUrl: back("openrouter") },
  );
  return visibility;
}

/** Whether a workspace uses Visibility at all, so that its object wakes to look whether something is due. */
export function usesVisibility(workspace: Workspace): boolean {
  const id = workspace.specOrNull()?.id;
  if (!id) return false;
  return workspace.store.getVisibility(id) !== undefined || workspace.store.getVisibilityAi(id) !== undefined;
}
