import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { StandInBox } from "./stand-in-box.js";

/*
 * The deployment's count of agents' containers awake heals itself (scaling step 4, 4 December 2026): a container
 * that stopped without giving its place back, as when its agent's object was started again meanwhile, held that
 * place for good, and once the count was full no agent could wake.
 */
let made = 0;
const count = () => env.CONTAINER_COUNT.get(env.CONTAINER_COUNT.idFromName(`count-${++made}`));
const awakeBox = (agentId: string) => {
  StandInBox.for(env.AGENTS.idFromName(agentId).toString(), env.FILES).running = true;
};

describe("the count of containers awake", () => {
  it("gives back, when it is full, the place of an agent whose container no longer runs", async () => {
    const counted = count();
    // An agent counted as awake whose container stopped: its object says that nothing runs.
    expect(await counted.take(`gone-${made}`, 1)).toEqual({ allowed: true, running: 1 });
    expect(await counted.take(`next-${made}`, 1)).toEqual({ allowed: true, running: 1 });
    expect(await counted.awake()).toEqual([`next-${made}`]);
  });

  it("keeps the place of an agent whose container runs, so that the ceiling still holds", async () => {
    const counted = count();
    const awake = `awake-${made}`;
    awakeBox(awake);
    expect((await counted.take(awake, 1)).allowed).toBe(true);
    expect(await counted.take(`other-${made}`, 1)).toEqual({ allowed: false, running: 1 });
    expect(await counted.awake()).toEqual([awake]);
  });
});
