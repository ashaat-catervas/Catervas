/** Whether a cloud agent is signed in to GitHub, as the host says it. The sign-in itself is never sent back. */
export interface CloudGitHub {
  saved: boolean;
  savedAt?: number;
  account?: { login: string | null; at: number } | null;
}

/** A GitHub sign-in under way: the short code the person confirms on github.com, and how it stands. */
export interface GitHubAttempt {
  id: string;
  userCode: string;
  verificationUri: string;
  expiresAt?: number;
  status: "waiting" | "done" | "failed";
  error?: string;
}

/** One of a cloud agent's connectors, as the host lists it. */
export interface CloudConnector {
  name: string;
  kind: "web" | "program" | "inside";
  /** Where its key is kept, in the host's words for the person. */
  keyKept: string;
  /** For a connector with a browser sign-in: whether it is signed in. */
  signedIn?: boolean;
  /** For a web connector whose service needs no sign-in at all. */
  open?: boolean;
  /** For a web connector that takes a key, which the host keeps and adds to each call, and no sign-in. */
  keyed?: boolean;
  url?: string;
  service?: string;
}

/** How often a GitHub sign-in under way is asked about. The host asks GitHub no sooner than GitHub allows. */
export const GITHUB_CHECK_MS = 3000;

/** What is said when the code was not confirmed in time. */
export const CODE_RAN_OUT = "The code ran out of time before it was confirmed. Press Sign in to GitHub to get a new one.";

/**
 * The next state of a sign-in under way, after one look at the host. A look that failed changes nothing, so that
 * the page looks again; once the code's time is up, the sign-in has failed, whatever the last look said.
 */
export function afterCheck(attempt: GitHubAttempt, answer: GitHubAttempt | undefined, now: number): GitHubAttempt {
  const next = answer ?? attempt;
  if (next.status === "waiting" && next.expiresAt !== undefined && now >= next.expiresAt) return { ...next, status: "failed", error: CODE_RAN_OUT };
  return next;
}

/** What the GitHub panel says, in words for the person. */
export function gitHubWords(github: CloudGitHub, agentName: string): string {
  if (!github.saved) return `${agentName} is not signed in to GitHub, so it cannot read or push to your repositories.`;
  const login = github.account?.login;
  return login ? `${agentName} is signed in to GitHub as ${login}.` : `${agentName} is signed in to GitHub.`;
}

/** What a sign-in under way says, in words for the person. */
export function attemptWords(attempt: GitHubAttempt): string {
  if (attempt.status === "done") return "Signed in. The agent uses it from its next message.";
  if (attempt.status === "failed") return attempt.error ?? "The sign-in did not finish. Press Sign in to GitHub to try again.";
  return "Open GitHub, type this code there and confirm. This page notices by itself when you have.";
}

/** What a connector's row says about its sign-in. */
export function connectorWords(connector: CloudConnector): string {
  if (connector.kind === "web" && !connector.open && !connector.keyed) return connector.signedIn ? "Signed in." : "Not signed in yet.";
  return connector.keyKept;
}

/** Whether a connector is signed in from the browser, so that its row offers "Sign in". */
export function signsInFromBrowser(connector: CloudConnector): boolean {
  return connector.kind === "web" && !connector.open && !connector.keyed;
}
