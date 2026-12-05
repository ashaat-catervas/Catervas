import { DurableObject } from "cloudflare:workers";
import type { AgentObject } from "./agent-object.js";

const RUNNING = "running";

/** What the count needs of the deployment: the agents' objects, to ask whether a counted container still runs. */
interface CountEnv {
  AGENTS?: DurableObjectNamespace<AgentObject>;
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
  /** Count this agent's container as awake, unless that would pass `most`. */
  async take(agentId: string, most: number): Promise<{ allowed: boolean; running: number }> {
    let running = this.running();
    if (running.includes(agentId)) return { allowed: true, running: running.length };
    if (running.length >= most) running = await this.heal(running);
    if (running.length >= most) return { allowed: false, running: running.length };
    this.ctx.storage.kv.put(RUNNING, [...new Set([...this.running(), agentId])]);
    return { allowed: true, running: this.running().length };
  }

  async give(agentId: string): Promise<void> {
    this.ctx.storage.kv.put(RUNNING, this.running().filter((id) => id !== agentId));
  }

  async awake(): Promise<string[]> {
    return this.running();
  }

  /**
   * Give back the slot of each counted agent whose container does not run. An agent that cannot be asked keeps its
   * slot, so that a fault in asking never lets more containers wake than the ceiling allows.
   */
  private async heal(running: string[]): Promise<string[]> {
    const agents = this.env.AGENTS;
    if (!agents) return running;
    const asleep = new Set<string>();
    await Promise.all(
      running.map(async (id) => {
        const awake = await agents
          .get(agents.idFromName(id))
          .containerAwake()
          .catch(() => true);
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
}
