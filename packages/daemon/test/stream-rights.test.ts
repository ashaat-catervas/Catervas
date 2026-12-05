import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { startDaemon, type AgentView, type GroupView } from "../src/index.js";
import { StandInPeople, STAND_IN_HEADER } from "../src/sockets.js";
import { Client, tempHome } from "./helpers.js";

/**
 * Each live reader remembers whether its person may see an agent, instead of asking for every event (scaling study,
 * step 5). What it remembers must give way at once when the people of a workspace change.
 */

let home: string;
let daemon: Awaited<ReturnType<typeof startDaemon>>;
let owner: Client;
let nadia: Client;
let workspace: GroupView;
let agent: AgentView;

beforeAll(async () => {
  home = tempHome();
  daemon = await startDaemon({
    home,
    port: 0,
    keyStore: null,
    sockets: { identity: new StandInPeople({ nadia: { email: "nadia@example.com", name: "Nadia" } }) },
  });
  owner = new Client(daemon);
  nadia = owner.as("nadia");
  workspace = await owner.call<GroupView>("POST", "/api/groups", { name: "Night shift" });
  agent = await owner.createAgent({ groupId: workspace.id, approvals: "auto-all" });
  await owner.call("POST", `/api/groups/${workspace.id}/invitations`, { email: "nadia@example.com", role: "member" });
  await nadia.call("GET", "/api/me");
});

afterAll(async () => {
  await owner.destroyAll();
  await daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

const replies = (heard: { type: string; event?: { type: string } }[]) => heard.filter((each) => each.type === "event" && each.event?.type === "turn.end").length;
const settle = async (check: () => boolean) => {
  const until = Date.now() + 10_000;
  while (!check() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 25));
};

describe("a live reader's rights", () => {
  it("stops sending an agent's replies at once to a person removed from its workspace", async () => {
    const socket = new WebSocket(`${daemon.url.replace("http", "ws")}/api/stream`, { headers: { [STAND_IN_HEADER]: "nadia", origin: daemon.url } });
    const heard: { type: string; event?: { type: string } }[] = [];
    socket.on("message", (data) => heard.push(JSON.parse(String(data))));
    await new Promise((resolve) => socket.once("open", resolve));
    socket.send(JSON.stringify({ type: "subscribe", agentId: agent.id }));
    await settle(() => heard.some((each) => each.type === "subscribed"));

    const session = await owner.newSession(agent.id);
    await owner.prompt(agent.id, session.id, "hello");
    await settle(() => replies(heard) === 1);
    expect(replies(heard)).toBe(1);

    await owner.call("DELETE", `/api/groups/${workspace.id}/members/nadia`);
    await owner.prompt(agent.id, session.id, "hello again");
    // The owner's own reader would have the reply by now; give the removed person's reader time to get it wrongly.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(replies(heard)).toBe(1);
    socket.close();
  });
});
