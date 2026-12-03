import type { FirstReader, StoredEvent } from "@catervas/core";
import type { KanbanPerson } from "../../daemon/src/kanban.js";

/** An approval request, or a question of Catervas's own, as an agent's object lists it before it is shown. */
export interface WaitingRequest {
  id: string;
  sessionId: string | null;
  /** The person whose message the agent was answering when it asked, if a person's message led to it. */
  askedOf?: string | null;
}

/**
 * Who a request is put to first, as on the daemon (`firstReader` in `packages/daemon/src/manager.ts`): the person
 * whose message led to it, while they are still in the workspace, or else the workspace's Owners. Anyone in the
 * workspace may answer it.
 */
export function firstReader(askedOf: string | null | undefined, people: KanbanPerson[]): FirstReader {
  const asker = askedOf ? people.find((person) => person.id === askedOf) : undefined;
  if (asker) return { kind: "person", personId: asker.id, name: asker.name };
  return { kind: "owners", people: people.filter((person) => person.role === "owner").map((person) => ({ personId: person.id, name: person.name })) };
}

/** Each waiting request with who it is put to first, for the dashboard's Inbox. */
export function withFirstReaders<T extends { pendingPermissions: (WaitingRequest & Record<string, unknown>)[] }>(view: T, people: KanbanPerson[]): T {
  return {
    ...view,
    pendingPermissions: view.pendingPermissions.map(({ askedOf, ...request }) => ({ ...request, askFirst: firstReader(askedOf, people) })),
  };
}

/** Whether a request is put first to this person. */
export function asksYou(askFirst: FirstReader, personId: string): boolean {
  return askFirst.kind === "person" ? askFirst.personId === personId : askFirst.people.some((owner) => owner.personId === personId);
}

/** An approval request a person answered, as the Inbox lists it under "Answered". */
export interface AnsweredApproval {
  agentId: string;
  agentName: string;
  sessionId: string | null;
  id: string;
  tool: string;
  choice: string | null;
  choiceLabel: string | null;
  by: { personId: string; name: string };
  at: number;
}

/**
 * The requests people answered, newest first, from an agent's record, as the daemon's `answeredApprovals` reads
 * them: each answer with the newest request of that id before it, because harness ids start again in each container.
 */
export function answeredFrom(agent: { id: string; name: string }, requests: StoredEvent[], answers: StoredEvent[], limit = 50): AnsweredApproval[] {
  const found: AnsweredApproval[] = [];
  for (const stored of answers) {
    if (stored.event.type !== "permission.answered") continue;
    const answer = stored.event;
    const asked = requests.find((each) => each.seq < stored.seq && each.event.type === "permission.request" && each.event.id === answer.id);
    const request = asked?.event.type === "permission.request" ? asked.event : null;
    found.push({
      agentId: agent.id,
      agentName: agent.name,
      sessionId: stored.sessionId,
      id: answer.id,
      tool: request?.tool ?? "",
      choice: answer.choice,
      choiceLabel: request?.options.find((each) => each.id === answer.choice)?.label ?? null,
      by: { personId: answer.personId, name: answer.name },
      at: stored.ts,
    });
  }
  return found.sort((a, b) => b.at - a.at).slice(0, limit);
}
