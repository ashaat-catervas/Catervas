import type { SessionView } from "@catervas/daemon";

/**
 * The small marks beside a conversation in an agent's list: what is happening
 * in it, and what it has done in a repository elsewhere. Each mark is a shape
 * with words for it, so that it never rests on colour alone.
 */
export interface StatusMark {
  kind: "working" | "waiting" | "done";
  label: string;
}

export interface RemoteMark {
  kind: "pushed" | "draft" | "open" | "merged" | "closed";
  label: string;
  /** Where the pull request can be read. Null when only a push was made. */
  url: string | null;
}

export function statusMark(session: Pick<SessionView, "status"> & { waitingForResult?: boolean }): StatusMark | null {
  switch (session.status) {
    case "working":
      return session.waitingForResult
        ? { kind: "working", label: "Working: waiting for a result. The agent carries on here by itself when it comes." }
        : { kind: "working", label: "The agent is working in this conversation" };
    case "waiting":
      return { kind: "waiting", label: "The agent is waiting for your answer" };
    case "done":
      return { kind: "done", label: "The agent has finished its answer" };
    default:
      return null;
  }
}

const PULL_REQUEST: Record<NonNullable<SessionView["pullRequest"]>["state"], string> = {
  draft: "a draft, not yet ready for review",
  open: "open",
  merged: "merged",
  closed: "closed without merging",
};

export function remoteMark(session: Pick<SessionView, "pushed" | "pullRequest">): RemoteMark | null {
  const pullRequest = session.pullRequest;
  if (pullRequest) {
    return {
      kind: pullRequest.state,
      label: `Pull request #${pullRequest.number}: ${PULL_REQUEST[pullRequest.state]}`,
      url: pullRequest.url,
    };
  }
  if (session.pushed) return { kind: "pushed", label: "Pushed to a remote repository. No pull request yet.", url: null };
  return null;
}
