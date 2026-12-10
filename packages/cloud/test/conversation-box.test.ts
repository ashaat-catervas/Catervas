import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { STAND_IN_HEADER } from "../../daemon/src/sockets.js";
import { chatContainersOn, containerOwner, conversationContainerId, RemoteBox } from "../src/conversation-box.js";
import { AgentSaves } from "../src/agent-files.js";
import { StandInBox } from "./stand-in-box.js";
import { workspaceCaps } from "./worker.js";

/*
 * A computer for each conversation, card 1 (owner, 9 December 2026): each conversation's container is held by an
 * object of its own, which starts it from the conversation's own saves, puts it to sleep, and keeps its place in the
 * counts of containers awake.
 */
type Answer = { status: number; body: any };
const worker = (exports as unknown as { default: Fetcher }).default;

async function call(who: string, method: string, path: string, body?: unknown): Promise<Answer> {
  const response = await worker.fetch(`https://catervas.test${path}`, {
    method,
    headers: { [STAND_IN_HEADER]: who, ...(body !== undefined && { "content-type": "application/json" }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text === "" ? undefined : JSON.parse(text) };
}

async function until<T>(check: () => Promise<T> | T, ms = 8_000): Promise<NonNullable<T>> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value as NonNullable<T>;
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

let made = 0;
async function agentWithConversations(count: number) {
  const group = await call("ada", "POST", "/api/groups", { name: `Chat boxes ${++made}` });
  const id = (await call("ada", "POST", "/api/agents", { name: "Max", harness: { id: "claude-code" }, groupId: group.body.id })).body.id as string;
  const sessions: string[] = [];
  for (let at = 0; at < count; at++) sessions.push((await call("ada", "POST", `/api/agents/${id}/sessions`)).body.id as string);
  const agent = env.AGENTS.get(env.AGENTS.idFromName(id));
  const workspace = env.WORKSPACES.get(env.WORKSPACES.idFromName(group.body.id as string));
  return { id, groupId: group.body.id as string, sessions, agent, workspace };
}

// Read from the stand-in's list, never through `StandInBox.for`, which drops the object's wait for the container's end.
const boxOf = (agentId: string, sessionId: string) => StandInBox.all.get(env.CONVERSATION_BOXES.idFromName(conversationContainerId(agentId, sessionId)).toString()) ?? ({ running: false } as StandInBox);

afterEach(() => {
  delete workspaceCaps.workspace;
});

describe("a container for each conversation", () => {
  it("names each conversation's container apart from the agent's own", () => {
    const id = conversationContainerId("agt_1", "ses_2");
    expect(containerOwner(id)).toEqual({ agentId: "agt_1", sessionId: "ses_2" });
    expect(containerOwner("agt_1")).toEqual({ agentId: "agt_1", sessionId: null });
  });

  it("is used only where the deployment binds the objects and switches it on", () => {
    expect(chatContainersOn({})).toBe(false);
    expect(chatContainersOn({ CONVERSATION_BOXES: {} })).toBe(false);
    expect(chatContainersOn({ CONVERSATION_BOXES: {}, CHAT_CONTAINERS: "off" })).toBe(false);
    expect(chatContainersOn({ CONVERSATION_BOXES: {}, CHAT_CONTAINERS: "on" })).toBe(true);
  });

  it("starts a container for each conversation, each counted as awake on its own", async () => {
    const { id, sessions, agent, workspace } = await agentWithConversations(2);
    const [first, second] = sessions as [string, string];
    expect(await agent.wakeConversation(first)).toMatchObject({ woke: true, from: "empty" });
    expect(await agent.wakeConversation(second)).toMatchObject({ woke: true, from: "empty" });
    expect(boxOf(id, first).running).toBe(true);
    expect(boxOf(id, second).running).toBe(true);
    expect(boxOf(id, first)).not.toBe(boxOf(id, second));
    // Each container was told whose it is, and holds the agent's settings, but its own key.
    const [a, b] = [boxOf(id, first).starts.at(-1)!, boxOf(id, second).starts.at(-1)!];
    expect(a.env.CATERVAS_CONVERSATION).toBe(first);
    expect(b.env.CATERVAS_AGENT).toBe(id);
    expect(a.env.CATERVAS_BOX_KEY).not.toBe(b.env.CATERVAS_BOX_KEY);
    expect(a.env.ANTHROPIC_API_KEY).toBe("stand-in");
    const running = await workspace.containersRunning();
    expect(running).toEqual(expect.arrayContaining([conversationContainerId(id, first), conversationContainerId(id, second)]));
    expect(await agent.conversationBoxes()).toEqual([
      { sessionId: first, awake: true },
      { sessionId: second, awake: true },
    ]);
    // Waking an awake conversation again starts nothing new.
    expect(await agent.wakeConversation(first)).toMatchObject({ woke: true });
    expect(boxOf(id, first).starts).toHaveLength(1);
  });

  it("sleeps into the conversation's own saves, gives its place back, and wakes with its files", async () => {
    const { id, sessions, agent, workspace } = await agentWithConversations(1);
    const [session] = sessions as [string];
    await agent.wakeConversation(session);
    const box = boxOf(id, session);
    box.disk.project.set("notes.md", "only in this conversation");
    box.disk.home.set(".config/memory.md", "remembered");
    expect(await agent.sleepConversation(session)).toEqual({ slept: true });
    expect(box.running).toBe(false);
    expect(await workspace.containersRunning()).not.toContain(conversationContainerId(id, session));
    // The saves are the conversation's own, apart from the agent's.
    expect((await new AgentSaves(env.FILES, id, session).list()).map((save) => save.kind).sort()).toEqual(["home", "project-full"]);
    expect(await new AgentSaves(env.FILES, id).list()).toEqual([]);
    expect(await agent.wakeConversation(session)).toMatchObject({ woke: true, from: "saves" });
    expect(box.disk.project.get("notes.md")).toBe("only in this conversation");
    expect(box.disk.home.get(".config/memory.md")).toBe("remembered");
    await agent.sleepConversation(session);
  });

  it("keeps to the workspace's cap, one place for each conversation's container", async () => {
    const { id, sessions, agent, workspace } = await agentWithConversations(2);
    const [first, second] = sessions as [string, string];
    // A new conversation can wake the agent's own container too: that keeps its place, and one more is allowed.
    workspaceCaps.workspace = (await workspace.containersRunning()).length + 1;
    expect(await agent.wakeConversation(first)).toMatchObject({ woke: true });
    const refused = await agent.wakeConversation(second);
    expect(refused).toMatchObject({ refused: { full: "workspace" } });
    expect(boxOf(id, second).running).toBe(false);
    await agent.sleepConversation(first);
    expect(await agent.wakeConversation(second)).toMatchObject({ woke: true });
    await agent.sleepConversation(second);
  });

  it("gives the place back and tells the conversation when its container stops without warning", async () => {
    const { id, sessions, agent, workspace } = await agentWithConversations(1);
    const [session] = sessions as [string];
    await agent.wakeConversation(session);
    // Killed from inside its object, as Cloudflare kills a container: the stand-in's end then runs in that object.
    await env.CONVERSATION_BOXES.get(env.CONVERSATION_BOXES.idFromName(conversationContainerId(id, session))).signal(9);
    expect(boxOf(id, session).running).toBe(false);
    await until(async () => !(await workspace.containersRunning()).includes(conversationContainerId(id, session)));
    const history = await until(async () => {
      const events = (await call("ada", "GET", `/api/agents/${id}/events?limit=500`)).body as { sessionId: string | null; event: { type: string; message?: string } }[];
      return events.find((each) => each.event.type === "error" && /conversation's container stopped without warning/.test(each.event.message ?? ""));
    });
    expect(history.sessionId).toBe(session);
  });

  it("is reached by the agent's object as a box like its own", async () => {
    const { id, sessions, agent } = await agentWithConversations(1);
    const [session] = sessions as [string];
    const stub = env.CONVERSATION_BOXES.get(env.CONVERSATION_BOXES.idFromName(conversationContainerId(id, session)));
    const remote = new RemoteBox(stub as never, () => agent.wakeConversation(session));
    expect(remote.running).toBe(false);
    await remote.start({ size: "standard-1", env: {}, labels: {} });
    expect(remote.running).toBe(true);
    const stats = (await (await remote.call("/stats")).json()) as { memory: unknown };
    expect(stats.memory).toBeDefined();
    await remote.destroy();
    expect(await remote.refresh()).toBe(false);
  });

  it("stops each conversation's container and forgets its saves when the agent is deleted", async () => {
    const { id, sessions, agent } = await agentWithConversations(1);
    const [session] = sessions as [string];
    await agent.wakeConversation(session);
    await agent.sleepConversation(session);
    await agent.wakeConversation(session);
    expect((await new AgentSaves(env.FILES, id, session).list()).length).toBeGreaterThan(0);
    expect((await call("ada", "DELETE", `/api/agents/${id}`)).status).toBe(204);
    expect(boxOf(id, session).running).toBe(false);
    expect(await new AgentSaves(env.FILES, id, session).list()).toEqual([]);
  });
});
