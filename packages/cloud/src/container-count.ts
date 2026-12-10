import { DurableObject } from "cloudflare:workers";
import type { AgentObject } from "./agent-object.js";
import { holderOf, type ConversationBoxObject } from "./conversation-box.js";

const RUNNING = "running";
/** The agents refused a place because the count was full, oldest first. Each is told when a place frees. */
const WAITING = "waiting";
/** How many waiting agents are told of one freed place. One takes it; the others are refused and wait on. */
export const TOLD_OF_A_PLACE = 3;

/** What the count needs of the deployment: the agents' objects, to ask whether a counted container still runs. */
interface CountEnv {
  AGENTS?: DurableObjectNamespace<AgentObject>;
  /** The conversations' own objects, for a container counted by a conversation's id (`conversationContainerId`). */
  CONVERSATION_BOXES?: DurableObjectNamespace<ConversationBoxObject>;
}

/**
 * A count of the agents' containers that are awake: `idFromName("all")` for the whole deployment, and
 * `idFromName("organisation:<id>")` for each organisation, against `ORGANISATION_CONTAINER_CEILING`. Cloudflare sets no upper limit
 * on running containers in the mode that gives each agent a size of its own, so the ceiling is kept here, in our
 * own code: a workspace's object asks these objects before a container wakes, and tells it when one sleeps. The
 * number is the deployment's to give, as `CONTAINER_CEILING`.
 *
 * The count heals itself (scaling step 4, 4 December 2026). A container can stop without its slot being given back,
 * such as when its agent's object was started again by a release meanwhile. Such a slot was taken for good. Now,
 * when the count is full, each agent counted is asked whether its container still runs, and the slots of those
 * that do not are given back before the answer.
 */
export class ContainerCountObject extends DurableObject<CountEnv> {
  /**
   * Count this agent's container as awake, unless that would pass `most`. A refused agent is put on the list of
   * those waiting, in the same step as the refusal, so that a place freed a moment later is not missed.
   */
  async take(agentId: string, most: number): Promise<{ allowed: boolean; running: number }> {
    let running = this.running();
    if (running.includes(agentId)) return { allowed: true, running: running.length };
    if (running.length >= most) running = await this.heal(running);
    if (running.length >= most) {
      if (!this.waitingList().includes(agentId)) this.ctx.storage.kv.put(WAITING, [...this.waitingList(), agentId]);
      return { allowed: false, running: running.length };
    }
    this.ctx.storage.kv.put(RUNNING, [...new Set([...this.running(), agentId])]);
    this.leave(agentId);
    return { allowed: true, running: this.running().length };
  }

  /**
   * The agent's container slept, stopped or died, or the agent is no longer waiting: it leaves the count and the
   * list of those waiting. The first waiting agents are then told that a place is free, without waiting for them to
   * wake. `quiet` is for a place given back because a later count refused the same waking: nothing was freed then,
   * and telling the waiting agents would have two refused agents wake each other without end.
   */
  async give(agentId: string, quiet = false): Promise<void> {
    const was = this.running();
    this.ctx.storage.kv.put(RUNNING, was.filter((id) => id !== agentId));
    this.leave(agentId);
    if (!quiet && was.includes(agentId)) this.tellWaiting();
  }

  /** The agents waiting for a place, oldest first. */
  async waiting(): Promise<string[]> {
    return this.waitingList();
  }

  /** The agent no longer waits for a place, as when the message that wanted it awake was taken back. */
  async stopWaiting(agentId: string): Promise<void> {
    this.leave(agentId);
    // It may have been told of a place it now leaves unused: the next ones are told instead.
    this.tellWaiting();
  }

  private leave(agentId: string): void {
    const waiting = this.waitingList();
    if (waiting.includes(agentId)) this.ctx.storage.kv.put(WAITING, waiting.filter((id) => id !== agentId));
  }

  /** Tell the first waiting agents that a place is free. Each tries to wake; the one that wins leaves the list. */
  private tellWaiting(): void {
    for (const id of this.waitingList().slice(0, TOLD_OF_A_PLACE)) {
      const holder = holderOf(this.env, id);
      if (holder) this.ctx.waitUntil(holder.placeFreed().catch(() => undefined));
    }
  }

  async awake(): Promise<string[]> {
    return this.running();
  }

  /**
   * Give back the slot of each counted agent whose container does not run. An agent that cannot be asked keeps its
   * slot, so that a fault in asking never lets more containers wake than the ceiling allows.
   */
  private async heal(running: string[]): Promise<string[]> {
    const asleep = new Set<string>();
    await Promise.all(
      running.map(async (id) => {
        const holder = holderOf(this.env, id);
        const awake = holder ? await holder.containerAwake().catch(() => true) : true;
        if (!awake) asleep.add(id);
      }),
    );
    if (asleep.size === 0) return running;
    // Read again after the questions, so that a waking or a sleep meanwhile is kept.
    const left = this.running().filter((id) => !asleep.has(id));
    this.ctx.storage.kv.put(RUNNING, left);
    return left;
  }

  private running(): string[] {
    return this.ctx.storage.kv.get<string[]>(RUNNING) ?? [];
  }

  private waitingList(): string[] {
    return this.ctx.storage.kv.get<string[]>(WAITING) ?? [];
  }
}
