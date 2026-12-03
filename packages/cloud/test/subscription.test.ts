import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { STAND_IN_HEADER } from "../../daemon/src/sockets.js";
import { AgentSaves } from "../src/agent-files.js";
import { SUBSCRIPTION_WORDS } from "../src/agent-object.js";
import { StandInBox, STAND_IN_SUBSCRIPTION_TOKEN } from "./stand-in-box.js";
import { agentSettings } from "./worker.js";

/**
 * An agent on a person's own Claude subscription. The person signs in to Claude Code inside the agent's container,
 * on Anthropic's own page; Catervas never sees or keeps the sign-in, so it is in no save, and it ends with each sleep.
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

const boxOf = (agentId: string) => StandInBox.all.get(env.AGENTS.idFromName(agentId).toString())!;

let made = 0;
async function agent() {
  const group = await call("ada", "POST", "/api/groups", { name: `Subscription ${++made}` });
  const created = await call("ada", "POST", "/api/agents", { name: "Sol", harness: { id: "claude-code" }, groupId: group.body.id });
  expect(created.status).toBe(201);
  const id = created.body.id as string;
  const session = await call("ada", "POST", `/api/agents/${id}/sessions`);
  return { id, groupId: group.body.id as string, sessionId: session.body.id as string };
}

const view = async (id: string) => (await call("ada", "GET", `/api/agents/${id}`)).body;

async function events(id: string, sessionId: string): Promise<{ type: string; role?: string; text?: string; message?: string }[]> {
  const read = (await call("ada", "GET", `/api/agents/${id}/events?session=${sessionId}&limit=2000`)).body as { event: { type: string } }[];
  return read.map((each) => each.event);
}

async function said(id: string, sessionId: string): Promise<string[]> {
  return (await events(id, sessionId)).filter((each) => each.type === "message.delta" && each.role === "assistant").map((each) => each.text!);
}

/** Open the agent's terminal as a person, and collect what it sends. */
async function terminal(who: string, agentId: string, query: string) {
  const answer = await worker.fetch(`https://catervas.test/api/agents/${agentId}/terminal?cols=100&rows=30&${query}`, { headers: { [STAND_IN_HEADER]: who, upgrade: "websocket" } });
  expect(answer.status).toBe(101);
  const socket = answer.webSocket!;
  socket.accept();
  const heard: { type: string; data?: string; error?: string }[] = [];
  socket.addEventListener("message", (message) => heard.push(JSON.parse(message.data as string)));
  return { socket, heard };
}

/** Sign the agent in, as the person does: open "Sign in to Claude", and type the code Anthropic's page gives. */
async function signIn(who: string, agentId: string, code = StandInBox.SIGN_IN_CODE) {
  const { socket, heard } = await terminal(who, agentId, "signIn=claude-subscription");
  await until(() => heard.some((each) => each.data?.includes("Paste code here")));
  socket.send(JSON.stringify({ type: "input", data: `${code}\r` }));
  await until(() => heard.some((each) => each.type === "exit"));
  return heard;
}

/** Everything the agent's saves hold, as text. */
async function savesText(agentId: string): Promise<string> {
  const saves = new AgentSaves(env.FILES, agentId);
  let text = "";
  for (const save of await saves.list()) text += await (await saves.get(save.name))!.text();
  return text;
}

afterEach(() => {
  agentSettings.idleMs = 1_000;
  agentSettings.subscriptions = true;
});

describe("an agent on a person's own Claude subscription", () => {
  it("is chosen by an Owner for their own subscription, starts its container with no model key, and keeps a message until the person signs it in", async () => {
    const { id, sessionId } = await agent();
    expect((await view(id)).modelAccount).toEqual({ uses: "workspace-key", person: null, signedIn: null, email: null, waitingForSignIn: false, subscriptionsOffered: true });
    const chosen = await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "subscription" });
    expect(chosen.status).toBe(200);
    expect(chosen.body.modelAccount).toMatchObject({ uses: "subscription", person: { name: "Ada" }, signedIn: null });

    expect((await call("ada", "POST", `/api/agents/${id}/sessions/${sessionId}/prompt`, { text: "hello" })).status).toBe(202);
    // The agent wakes, finds no sign-in, says so plainly once, and keeps the message.
    await until(async () => (await events(id, sessionId)).some((each) => each.type === "error"));
    const box = boxOf(id);
    expect(Object.keys(box.starts.at(-1)!.env)).not.toContain("ANTHROPIC_API_KEY");
    expect((await events(id, sessionId)).find((each) => each.type === "error")!.message).toBe(SUBSCRIPTION_WORDS.signInAgain("Sol", "Ada"));
    expect(await view(id)).toMatchObject({ waiting: 1, modelAccount: { waitingForSignIn: true, signedIn: false } });

    const heard = await signIn("ada", id);
    expect(heard.some((each) => each.data?.includes("Login successful"))).toBe(true);
    expect(box.programs.at(-1)).toBe("claude");
    // Signed in, the harness is started again in the same container, and answers the message it was kept.
    await until(async () => (await said(id, sessionId)).includes("echo: hello"));
    expect(await view(id)).toMatchObject({ waiting: 0, modelAccount: { uses: "subscription", signedIn: true, email: "ada@claude.test", waitingForSignIn: false } });
    expect((await events(id, sessionId)).filter((each) => each.type === "error")).toHaveLength(1);
  });

  it("keeps the sign-in out of every save, so that it ends when the agent sleeps, and the person signs in again after a wake", async () => {
    const { id, sessionId } = await agent();
    await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "subscription" });
    await call("ada", "POST", `/api/agents/${id}/start`);
    await signIn("ada", id);
    await call("ada", "POST", `/api/agents/${id}/sessions/${sessionId}/prompt`, { text: "remember plum" });
    await until(async () => (await said(id, sessionId)).includes("I will remember plum."));
    expect(boxOf(id).disk.home.has(".claude/.credentials.json")).toBe(true);
    const snapshots = boxOf(id).snapshots.size;

    expect((await call("ada", "POST", `/api/agents/${id}/stop`)).body.asleep).toBe(true);
    const saved = await savesText(id);
    expect(saved).toContain("remember plum");
    expect(saved).not.toContain(STAND_IN_SUBSCRIPTION_TOKEN);
    expect(saved).not.toContain("credentials");
    // No snapshot of the disk is taken either, though this deployment takes them for other agents.
    expect(boxOf(id).snapshots.size).toBe(snapshots);

    await call("ada", "POST", `/api/agents/${id}/sessions/${sessionId}/prompt`, { text: "what did I ask you to remember?" });
    await until(async () => (await view(id)).modelAccount.waitingForSignIn === true);
    expect(boxOf(id).disk.home.has(".claude/.credentials.json")).toBe(false);
    await signIn("ada", id);
    await until(async () => (await said(id, sessionId)).includes("You asked me to remember plum."));
  });

  it("says so when the sign-in is not finished, and lets only the person whose subscription it is sign the agent in", async () => {
    const { id, groupId, sessionId } = await agent();
    await call("ada", "POST", `/api/groups/${groupId}/invitations`, { email: "bo@example.com", role: "owner" });
    await call("bo", "GET", "/api/me");
    // An agent on the workspace's key offers no sign-in in its terminal.
    const none = await terminal("ada", id, "signIn=claude-subscription");
    expect((await until(() => none.heard.find((each) => each.type === "error"))).error).toBe(SUBSCRIPTION_WORDS.noSignInHere);

    await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "subscription" });
    const other = await terminal("bo", id, "signIn=claude-subscription");
    expect((await until(() => other.heard.find((each) => each.type === "error"))).error).toBe(SUBSCRIPTION_WORDS.onlyThePerson("Ada"));

    // A wrong code is asked for again; the person gives up and closes the sign-in.
    const wrong = await terminal("ada", id, "signIn=claude-subscription");
    await until(() => wrong.heard.some((each) => each.data?.includes("Paste code here")));
    wrong.socket.send(JSON.stringify({ type: "input", data: "a wrong code\r" }));
    await until(() => wrong.heard.some((each) => each.data?.includes("Copy all of it")));
    wrong.socket.close(1000, "closed");
    const all = async () => (await call("ada", "GET", `/api/agents/${id}/events?limit=2000`)).body as { event: { message?: string } }[];
    await until(async () => (await all()).some((each) => each.event.message === SUBSCRIPTION_WORDS.notFinished("Sol")));
    expect((await view(id)).modelAccount.signedIn).toBe(false);
    // A message sent now is still kept for the sign-in.
    await call("ada", "POST", `/api/agents/${id}/sessions/${sessionId}/prompt`, { text: "hello" });
    await until(async () => (await view(id)).modelAccount.waitingForSignIn === true);
  });

  it("is not offered where the deployment has not switched subscriptions on, as in production until the owner accepts Anthropic's terms", async () => {
    const { id } = await agent();
    agentSettings.subscriptions = false;
    expect((await view(id)).modelAccount.subscriptionsOffered).toBe(false);
    const refused = await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "subscription" });
    expect(refused).toMatchObject({ status: 403, body: { error: SUBSCRIPTION_WORDS.notOffered } });
  });

  it("is chosen only by someone who may open the agent's terminal, and not for a locked agent", async () => {
    const { id, groupId } = await agent();
    await call("ada", "POST", `/api/groups/${groupId}/invitations`, { email: "bo@example.com", role: "member" });
    await call("bo", "GET", "/api/me");
    expect((await call("bo", "PUT", `/api/agents/${id}/model-account`, { uses: "subscription" })).status).toBe(403);
    expect((await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "mine" })).status).toBe(400);

    expect((await call("ada", "PUT", `/api/agents/${id}/internet`, { locked: true, allow: [] })).status).toBe(200);
    const locked = await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "subscription" });
    expect(locked).toMatchObject({ status: 409, body: { error: SUBSCRIPTION_WORDS.locked } });

    await call("ada", "PUT", `/api/agents/${id}/internet`, { locked: false, allow: [] });
    await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "subscription" });
    const lock = await call("ada", "PUT", `/api/agents/${id}/internet`, { locked: true, allow: [] });
    expect(lock.status).toBe(409);
    expect(lock.body.error).toContain("cannot be locked");
  });

  it("goes back to the workspace's key: signed out first, started with the key again, and given the messages it kept", async () => {
    const { id, sessionId } = await agent();
    await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "subscription" });
    await call("ada", "POST", `/api/agents/${id}/start`);
    await signIn("ada", id);
    await call("ada", "POST", `/api/agents/${id}/stop`);
    await call("ada", "POST", `/api/agents/${id}/sessions/${sessionId}/prompt`, { text: "kept for later" });
    await until(async () => (await view(id)).modelAccount.waitingForSignIn === true);

    const back = await call("ada", "PUT", `/api/agents/${id}/model-account`, { uses: "workspace-key" });
    expect(back.body.modelAccount).toEqual({ uses: "workspace-key", person: null, signedIn: null, email: null, waitingForSignIn: false, subscriptionsOffered: true });
    await until(async () => (await said(id, sessionId)).includes("echo: kept for later"));
    expect(boxOf(id).starts.at(-1)!.env.ANTHROPIC_API_KEY).toBe("stand-in");
  });
});
