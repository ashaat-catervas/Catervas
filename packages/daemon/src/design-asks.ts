import type { StoredEvent } from "@catervas/core";
import { CatervasError } from "./errors.js";
import { kindName, type WorkspaceItems } from "./items.js";
import type { AgentView } from "./manager.js";
import type { Store } from "./store.js";

/** What this needs of the agent manager, so that it can be tried without one. */
export interface AskHost {
  get(agentId: string): AgentView;
  newSession(agentId: string): Promise<{ id: string }>;
  prompt(agentId: string, sessionId: string, text: string): Promise<void>;
  busyIn(agentId: string, sessionId: string): boolean;
  hasSession(agentId: string, sessionId: string): boolean;
  on(event: "event", listener: (agentId: string, stored: StoredEvent) => void): unknown;
}

export interface AskAnswer {
  /** The conversation the request went to, which the owner can open to read what the agent said. */
  sessionId: string;
  /** True when the agent was in the middle of a reply there, so the request waits its turn. */
  waiting: boolean;
}

/**
 * The owner selects a piece of a design and asks an agent to change it. The
 * request goes to the agent as an ordinary message that names the design, the
 * page and the piece by their ids, in a conversation kept for that design and
 * that agent.
 *
 * When the agent is in the middle of a reply in that conversation, the
 * request waits here, in the daemon, and is sent when the reply ends. So it
 * is delivered even if the owner has left the page. Requests that are waiting
 * are lost if Catervas itself is restarted.
 */
export class DesignAsks {
  /** Requests waiting for a reply to end, by "<agent id> <conversation id>", oldest first. */
  private readonly waiting = new Map<string, string[]>();
  /** Conversations a request is being handed to right now, before the agent has begun its reply. */
  private readonly sending = new Set<string>();

  constructor(
    private readonly host: AskHost,
    private readonly items: WorkspaceItems,
    private readonly store: Store,
  ) {
    host.on("event", (agentId, stored) => {
      if (stored.event.type === "turn.end" && stored.sessionId !== null) void this.next(agentId, stored.sessionId);
    });
  }

  async ask(itemId: string, agentId: string, pageId: string, pieceId: string | null, words: string): Promise<AskAnswer> {
    const item = this.items.get(itemId);
    if (item.kind !== "design") throw new CatervasError(400, `"${item.name}" is a ${item.kind}; an agent is asked about slides or a creative this way.`);
    const agent = this.host.get(agentId);
    if (agent.group?.id !== item.groupId) {
      throw new CatervasError(403, `${agent.name} is not in this workspace, so it cannot reach "${item.name}".`);
    }
    if (agent.state !== "running") {
      throw new CatervasError(409, `${agent.name} is not running. Start it, then ask again.`);
    }
    const read = this.items.readDesign(item.groupId, item.id);
    const page = read.pages.find((each) => each.id === pageId);
    if (!page) throw new CatervasError(404, "That page is no longer there. It may have been deleted.");
    const piece = pieceId === null ? null : page.pieces.find((each) => each.id === pieceId);
    if (piece === undefined) throw new CatervasError(404, "That piece is no longer on the page. It may have been deleted.");

    const what = kindName({ kind: "design", content: JSON.stringify(item.content) });
    const where =
      piece === null
        ? `page ${page.page} (id ${page.id})`
        : `page ${page.page} (id ${page.id}), the ${piece.kind} piece with the id ${piece.id}${piece.kind === "text" ? `, which reads "${piece.text.replace(/\s+/g, " ").slice(0, 120)}"` : ""}`;
    const message = [
      `About the ${what} "${item.name}" (id ${item.id}) in this workspace, ${where}:`,
      "",
      words,
      "",
      `Read it with read_design and change it with the design tools of catervas-workspace. Change only what this asks for, and leave every other piece as it is, because the person may have changed them by hand.`,
    ].join("\n");

    let sessionId = this.store.designConversation(item.id, agentId);
    if (sessionId === null || !this.host.hasSession(agentId, sessionId)) {
      sessionId = (await this.host.newSession(agentId)).id;
      this.store.setDesignConversation(item.id, agentId, sessionId);
    }
    const key = `${agentId} ${sessionId}`;
    if (this.host.busyIn(agentId, sessionId) || this.sending.has(key) || (this.waiting.get(key)?.length ?? 0) > 0) {
      const queue = this.waiting.get(key) ?? [];
      if (queue.length >= 20) throw new CatervasError(429, `${agent.name} already has 20 requests waiting about this. Let it catch up first.`);
      queue.push(message);
      this.waiting.set(key, queue);
      return { sessionId, waiting: true };
    }
    await this.send(key, agentId, sessionId, message);
    return { sessionId, waiting: false };
  }

  /** Hand a request to the agent. Until it is handed over, another request for the same conversation waits. */
  private async send(key: string, agentId: string, sessionId: string, message: string): Promise<void> {
    this.sending.add(key);
    try {
      await this.host.prompt(agentId, sessionId, message);
    } finally {
      this.sending.delete(key);
    }
  }

  /** A reply ended: send the request that has waited longest in that conversation. */
  private async next(agentId: string, sessionId: string): Promise<void> {
    const key = `${agentId} ${sessionId}`;
    const queue = this.waiting.get(key);
    const message = queue?.shift();
    if (queue && queue.length === 0) this.waiting.delete(key);
    if (message === undefined) return;
    try {
      await this.send(key, agentId, sessionId, message);
    } catch {
      // The agent was stopped or the conversation deleted meanwhile. What waited for it has nowhere to go.
      this.waiting.delete(key);
    }
  }
}
