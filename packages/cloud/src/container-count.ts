import { DurableObject } from "cloudflare:workers";

const RUNNING = "running";

/**
 * One count, for the whole deployment, of the agents' containers that are awake. Cloudflare sets no upper limit
 * on running containers in the mode that gives each agent a size of its own, so the ceiling is kept here, in our
 * own code: a workspace's object asks this object before a container wakes, and tells it when one sleeps. The
 * number is the deployment's to give, as `CONTAINER_CEILING`.
 */
export class ContainerCountObject extends DurableObject {
  /** Count this agent's container as awake, unless that would pass `most`. */
  async take(agentId: string, most: number): Promise<{ allowed: boolean; running: number }> {
    const running = this.running();
    if (running.includes(agentId)) return { allowed: true, running: running.length };
    if (running.length >= most) return { allowed: false, running: running.length };
    this.ctx.storage.kv.put(RUNNING, [...running, agentId]);
    return { allowed: true, running: running.length + 1 };
  }

  async give(agentId: string): Promise<void> {
    this.ctx.storage.kv.put(RUNNING, this.running().filter((id) => id !== agentId));
  }

  async awake(): Promise<string[]> {
    return this.running();
  }

  private running(): string[] {
    return this.ctx.storage.kv.get<string[]>(RUNNING) ?? [];
  }
}
