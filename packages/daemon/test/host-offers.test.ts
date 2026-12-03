import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EVERYTHING_OFFERED } from "@catervas/core";
import { Client, boot, tempHome } from "./helpers.js";

describe("what this Catervas offers the dashboard", () => {
  let client: Client;
  beforeAll(async () => {
    client = await boot(tempHome());
  });
  afterAll(async () => {
    await client.daemon.close();
  });

  it("is everything, on a person's own machine", async () => {
    expect(await client.call("GET", "/api/host")).toEqual(EVERYTHING_OFFERED);
    // Everything but what only the cloud host has: the workspace's own model key and spending limit, agents that
    // it runs itself, and a sign-in in front of it that a person can end.
    const { workspaceKeys, hostedAgents, signOut, workspaceLive, ...rest } = EVERYTHING_OFFERED;
    expect(workspaceKeys).toBe(false);
    expect(hostedAgents).toBe(false);
    expect(signOut).toBe(false);
    // Its one live connection carries everything, so it keeps none for each workspace.
    expect(workspaceLive).toBe(false);
    expect(Object.values(rest).every((offered) => offered === true)).toBe(true);
  });
});
