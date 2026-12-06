import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { AgentSaves, SAVE_CLOCK_SLACK_MS, type AgentFilesProps } from "../src/agent-files.js";

const filesFor = (props: AgentFilesProps) => (exports as unknown as { AgentFiles: (options: { props: AgentFilesProps }) => Fetcher }).AgentFiles({ props });
const body = (text: string) => new Blob([text]).stream();

// Gap 5 of the cloud audit: code in the container uploaded saves named far in the future, which were brought back on
// every waking from saves and never cleaned up, while each real save was deleted.
describe("an agent's saves", () => {
  it("refuses a save whose name holds a time far from now, and takes one made now", async () => {
    const files = filesFor({ agentId: "ag_savesclock1" });
    const planted = await files.fetch("https://files.internal/save/home-9999999999999999", { method: "PUT", body: "planted" });
    expect(planted.status).toBe(400);
    const old = await files.fetch(`https://files.internal/save/home-${Date.now() - 2 * SAVE_CLOCK_SLACK_MS}`, { method: "PUT", body: "old" });
    expect(old.status).toBe(400);
    const now = await files.fetch(`https://files.internal/save/home-${Date.now()}`, { method: "PUT", body: "real" });
    expect(now.status).toBe(200);
    expect((await new AgentSaves(env.FILES, "ag_savesclock1").list()).map((save) => save.kind)).toEqual(["home"]);
  });

  it("brings back and keeps the save R2 received last, whatever time its name holds", async () => {
    const saves = new AgentSaves(env.FILES, "ag_savesorder1");
    // A save planted before the check existed, then a real one.
    await saves.put("home-9999999999999999", body("planted"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    const real = `home-${Date.now()}`;
    await saves.put(real, body("real"));
    expect(await saves.toRestore()).toEqual([real]);
    await saves.prune(1);
    expect((await saves.list()).map((save) => save.name)).toEqual([real]);
  });
});
