import fs from "node:fs";
import net from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, boot, sleep, tempHome } from "./helpers.js";

let home: string;
let client: Client;

type Preview = { port: number; url: string };
const previews = (agentId: string) => client.call<Preview[]>("GET", `/api/agents/${agentId}/previews`);

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("ports and previews", () => {
  it("gives each agent its own range of ports", async () => {
    const first = await client.createAgent();
    const second = await client.createAgent();
    const ask = async (agentId: string, text: string) =>
      client.ask(agentId, (await client.newSession(agentId)).id, text);

    const firstPort = Number(await ask(first.id, "env PORT"));
    const secondPort = Number(await ask(second.id, "env PORT"));
    expect(firstPort).toBeGreaterThan(1024);
    expect(Math.abs(firstPort - secondPort)).toBeGreaterThanOrEqual(20);
    expect(await ask(first.id, "env CATERVAS_PORTS")).toBe(`${firstPort}-${firstPort + 19}`);
  });

  it("passes over a block of ports in which another program already listens", async () => {
    const ask = async (agentId: string, text: string) => client.ask(agentId, (await client.newSession(agentId)).id, text);
    const first = await client.createAgent();
    const firstPort = Number(await ask(first.id, "env PORT"));
    // Something else, such as another Catervas, listens in the block after it.
    const other = net.createServer();
    await new Promise<void>((resolve) => other.listen(firstPort + 25, "127.0.0.1", () => resolve()));
    try {
      const second = await client.createAgent();
      const secondPort = Number(await ask(second.id, "env PORT"));
      expect(secondPort > firstPort + 25 || secondPort + 19 < firstPort + 25).toBe(true);
    } finally {
      await new Promise((resolve) => other.close(resolve));
    }
  });

  it("shows what an agent is serving, and lets it be opened", async () => {
    const serving = await client.createAgent({ name: "web-builder" });
    const quiet = await client.createAgent();
    expect(await previews(serving.id)).toEqual([]);

    const session = await client.newSession(serving.id);
    const port = Number(await client.ask(serving.id, session.id, "listen"));

    expect(await previews(serving.id)).toEqual([{ port, url: `http://localhost:${port}` }]);
    // Another agent's list does not include it.
    expect(await previews(quiet.id)).toEqual([]);

    const page = await fetch(`http://127.0.0.1:${port}/`);
    expect(await page.text()).toBe("served by web-builder");
  });

  it("shows only the ports in the agent's own block, not the helper ports its tools open", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    const [port, helper] = (await client.ask(agent.id, session.id, "listen-with-helper")).split(" ").map(Number);
    // The helper really is serving, so leaving it out is a choice, not a miss.
    expect(await (await fetch(`http://127.0.0.1:${helper}/`)).text()).toBe("a helper");
    expect(await previews(agent.id)).toEqual([{ port, url: `http://localhost:${port}` }]);
  });

  it("shows a server the agent left running in the background, and stops it with the agent", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    const port = Number(await client.ask(agent.id, session.id, "listen-detached"));
    const serving = async () => {
      try {
        return (await (await fetch(`http://127.0.0.1:${port}/`)).text()) === "served in the background";
      } catch {
        return false;
      }
    };
    for (let attempt = 0; attempt < 100 && !(await serving()); attempt++) await sleep(50);
    expect(await previews(agent.id)).toEqual([{ port, url: `http://localhost:${port}` }]);

    await client.call("POST", `/api/agents/${agent.id}/stop`);
    for (let attempt = 0; attempt < 100 && (await serving()); attempt++) await sleep(50);
    expect(await serving()).toBe(false);
  });

  it("shows nothing for an agent that is stopped", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, "listen");
    await client.call("POST", `/api/agents/${agent.id}/stop`);
    expect(await previews(agent.id)).toEqual([]);
  });

  it("frees an agent's range for reuse once the agent is deleted", async () => {
    const first = await client.createAgent({ start: false });
    const range = (await client.agent(first.id)) as unknown as { id: string };
    await client.call("DELETE", `/api/agents/${range.id}`);
    const second = await client.createAgent();
    const session = await client.newSession(second.id);
    expect(Number(await client.ask(second.id, session.id, "env PORT"))).toBeGreaterThan(1024);
  });
});
