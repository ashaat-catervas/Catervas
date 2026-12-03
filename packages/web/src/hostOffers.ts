import type { HostOffers } from "@catervas/core";

/**
 * Whether this Catervas shows the page "Connectors and skills": for its own shelf, or for the Ecosystems section
 * alone, as the cloud does, which reads the ready-made lists for the names and descriptions of each part.
 */
export function offersLibrary(offers: Pick<HostOffers, "shelf" | "ecosystems">): boolean {
  return offers.shelf || offers.ecosystems;
}

/** The addresses the dashboard reads when it starts, and whether this Catervas offers each one. */
export function startReads(offers: HostOffers): Record<string, boolean> {
  return {
    "/api/agents": offers.agents,
    "/api/harnesses": offers.agents,
    "/api/groups": true,
    "/api/toolchains": offers.agents,
    "/api/connectors": offers.shelf,
    "/api/skills": offers.shelf,
    "/api/catalog": offersLibrary(offers),
    "/api/skill-catalog": offersLibrary(offers),
    "/api/github": offers.github,
    "/api/runtimes": offers.agents,
    "/api/discord": offers.discord,
    "/api/harness-accounts": offers.agents,
    "/api/voice": offers.voice,
    "/api/jobs": offers.jobs,
    "/api/goals": true,
    "/api/first-use": offers.firstUse,
  };
}

/**
 * The page the dashboard opens on: Home with agents; where agents are not offered, the first workspace; else
 * the first-run page, where the first agent is made.
 */
export function firstPage(agentCount: number, offers: HostOffers, firstGroupId: string | null): { page: "home" | "groups" | "agents"; groupId?: string } {
  if (agentCount > 0) return { page: "home" };
  if (!offers.agents && firstGroupId !== null) return { page: "groups", groupId: firstGroupId };
  return { page: "agents" };
}
