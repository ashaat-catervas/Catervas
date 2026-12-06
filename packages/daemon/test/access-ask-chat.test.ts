import fs from "node:fs";
import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AccessView } from "@catervas/core";
import { startDaemon, type AgentView, type LibraryConnector, type SlackStatus } from "../src/index.js";
import { slackSurface } from "../src/slack.js";
import { FakeDiscord } from "./fakes.js";
import { FakeSlack, type FakeApp } from "./slack-fake.js";
import { Client, sleep, tempHome } from "./helpers.js";

/**
 * Levels of access to connectors, answered away from the dashboard: when a connector tool is at Ask, the question
 * Catervas asks before the tool runs also reaches the person on Discord and on Slack, with the three answers Allow
 * once, Refuse and Always allow, and the answer given there lets the tool run or refuses it.
 */

const TOOLS = [
  { name: "write_note", description: "Write a note", inputSchema: { type: "object" }, annotations: { readOnlyHint: false, destructiveHint: false } },
];

/** A connector service reached over the network that counts the calls it gets. */
class NotesService {
  readonly calls: string[] = [];
  private server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const message = JSON.parse(body || "{}");
      let result: unknown = {};
      if (message.method === "tools/list") result = { tools: TOOLS };
      if (message.method === "tools/call") {
        this.calls.push(message.params.name);
        result = { content: [{ type: "text", text: `did ${message.params.name}` }] };
      }
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }));
    });
  });
  origin = "";
  async start() {
    await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    this.origin = `http://127.0.0.1:${(this.server.address() as { port: number }).port}`;
  }
  stop() {
    return new Promise((resolve) => this.server.close(resolve));
  }
}

type Server = { url: string; headers: { name: string; value: string }[] };

let home: string;
let client: Client;
let discord: FakeDiscord;
let slack: FakeSlack;
let service: NotesService;
let notes: LibraryConnector;

async function until(done: () => boolean, what: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!done()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await sleep(20);
  }
}

/** Call a tool through the connector the agent was given, as its agent program would. */
async function call(server: Server, tool: string) {
  const response = await fetch(server.url, {
    method: "POST",
    headers: { "content-type": "application/json", ...Object.fromEntries(server.headers.map((each) => [each.name, each.value])) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: tool, arguments: { title: "Lunch" } } }),
  });
  const text = await response.text();
  const json = text.startsWith("event:") || text.startsWith("data:") ? JSON.parse(text.split("\n").find((line) => line.startsWith("data:"))!.slice(5)) : JSON.parse(text);
  return json.result as { content: { text: string }[]; isError?: boolean };
}

/** An agent with the notes connector, running, and the connector as its agent program was given it. */
async function agentWithNotes(name: string): Promise<{ agent: AgentView; server: Server }> {
  const agent = await client.createAgent({ name, start: false });
  await client.call("POST", `/api/agents/${agent.id}/connectors`, { connectorId: notes.id });
  await client.call("POST", `/api/agents/${agent.id}/start`);
  const session = await client.newSession(agent.id);
  const [server] = JSON.parse(await client.ask(agent.id, session.id, "connectors")) as Server[];
  // The agent program lists the tools first, as a real one does, so Catervas learns from their hints that this one writes.
  await fetch(server!.url, {
    method: "POST",
    headers: { "content-type": "application/json", ...Object.fromEntries(server!.headers.map((each) => [each.name, each.value])) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
  }).then((response) => response.text());
  return { agent: await client.agent(agent.id), server: server! };
}

beforeAll(async () => {
  service = new NotesService();
  await service.start();
  discord = new FakeDiscord();
  slack = new FakeSlack();
  await slack.start();
  home = tempHome();
  client = new Client(
    await startDaemon({ home, port: 0, discord: discord.factory, slack: slackSurface({ apiBase: `${slack.url}/api` }), loadTimeoutMs: 3000 }),
  );
  notes = await client.call("POST", "/api/connectors", { kind: "http", name: "notes", url: `${service.origin}/mcp` });
  await client.call("PUT", "/api/discord", { token: "bot-secret" });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  await slack.stop();
  await service.stop();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("a connector tool at Ask, answered on Discord", () => {
  const question = (channel: string) =>
    discord.messages(channel).filter((each) => each.content.includes('"write_note" (Write) in notes')).at(-1);

  it("shows the question with Allow once, Refuse and Always allow, and Allow once lets the tool run", async () => {
    const { agent, server } = await agentWithNotes("Note Taker");
    await until(() => discord.names().includes("note-taker"), "the channel #note-taker");
    const running = call(server, "write_note");
    await until(() => question("note-taker")?.buttons.length === 3, "the question in #note-taker");
    const asked = question("note-taker")!;
    expect(asked.content).toContain("**Note Taker asks to use:**");
    expect(asked.content).toContain("title: Lunch");
    expect(asked.buttons.map((button) => button.label)).toEqual(["Allow once", "Refuse", "Always allow Write for Note Taker"]);
    expect(asked.buttons.map((button) => button.tone)).toEqual(["allow", "reject", "allow"]);
    expect(service.calls).toEqual([]);

    expect(await discord.press("note-taker", "Allow once")).toBeNull();
    expect((await running).content[0]!.text).toBe("did write_note");
    await until(() => asked.content.includes("Answered: Allow once"), "the question to say it was answered");
    expect(asked.buttons).toEqual([]);
    expect((await client.agent(agent.id)).pendingPermissions).toHaveLength(0);
  });

  it("passes nothing on when the person presses Refuse", async () => {
    const { server } = await agentWithNotes("Note Refuser");
    const before = service.calls.length;
    await until(() => discord.names().includes("note-refuser"), "the channel #note-refuser");
    const running = call(server, "write_note");
    await until(() => question("note-refuser")?.buttons.length === 3, "the question in #note-refuser");
    expect(await discord.press("note-refuser", "Refuse")).toBeNull();
    const refused = await running;
    expect(refused.isError).toBe(true);
    expect(refused.content[0]!.text).toMatch(/refused this use of "write_note"/);
    expect(service.calls.length).toBe(before);
  });

  it("sets Always allow from the third button, so the next call asks nothing", async () => {
    const { agent, server } = await agentWithNotes("Note Truster");
    await until(() => discord.names().includes("note-truster"), "the channel #note-truster");
    const running = call(server, "write_note");
    await until(() => question("note-truster")?.buttons.length === 3, "the question in #note-truster");
    expect(await discord.press("note-truster", "Always allow Write for Note Truster")).toBeNull();
    expect((await running).content[0]!.text).toBe("did write_note");
    const view = await client.call<AccessView>("GET", `/api/agents/${agent.id}/access`);
    expect(view.connectors[0]!.categories.find((each) => each.name === "Write")).toMatchObject({ level: "allow", from: "agent" });
    const count = discord.messages("note-truster").length;
    expect((await call(server, "write_note")).content[0]!.text).toBe("did write_note");
    await sleep(600);
    expect(discord.messages("note-truster").slice(count).some((each) => each.buttons.length > 0)).toBe(false);
  });

  it("refuses a stranger's press, so the tool still waits for the owner", async () => {
    const { agent, server } = await agentWithNotes("Note Guard");
    await until(() => discord.names().includes("note-guard"), "the channel #note-guard");
    const running = call(server, "write_note");
    await until(() => question("note-guard")?.buttons.length === 3, "the question in #note-guard");
    expect(await discord.press("note-guard", "Allow once", "stranger")).toMatch(/Only the owner/);
    expect((await client.agent(agent.id)).pendingPermissions).toHaveLength(1);
    expect(await discord.press("note-guard", "Refuse")).toBeNull();
    expect((await running).isError).toBe(true);
  });
});

describe("a connector tool at Ask, answered on Slack", () => {
  const connect = (agent: AgentView, app: FakeApp) =>
    client.call<SlackStatus>("PUT", `/api/agents/${agent.id}/slack`, { appToken: app.appToken, botToken: app.botToken });
  const question = (app: FakeApp) =>
    slack.messages.filter((each) => each.by === app.botToken && each.text.includes('"write_note" (Write) in notes')).at(-1);
  const buttons = (app: FakeApp): { action_id: string; text: { text: string }; style?: string }[] =>
    question(app)?.blocks?.find((block) => block.type === "actions")?.elements ?? [];

  async function paired(name: string) {
    const made = await agentWithNotes(name);
    const app = slack.addApp(name);
    const connected = await connect(made.agent, app);
    slack.dm(app, "owner", connected.pairingCode!);
    await until(() => slack.said(app, "owner").some((each) => each.includes("Paired.")), "the pairing");
    return { ...made, app };
  }

  it("shows the question with the three buttons, and Allow once lets the tool run", async () => {
    const { agent, server, app } = await paired("slack-notes");
    const running = call(server, "write_note");
    await until(() => buttons(app).length === 3, "the question with buttons");
    const asked = question(app)!;
    expect(asked.text).toContain("*slack-notes asks to use:*");
    expect(buttons(app).map((button) => button.text.text)).toEqual(["Allow once", "Refuse", "Always allow Write for slack-notes"]);
    const before = service.calls.length;

    slack.press(app, "stranger", asked, buttons(app)[0]!.action_id);
    await sleep(400);
    expect((await client.agent(agent.id)).pendingPermissions).toHaveLength(1);
    expect(service.calls.length).toBe(before);

    slack.press(app, "owner", asked, buttons(app)[0]!.action_id);
    expect((await running).content[0]!.text).toBe("did write_note");
    await until(() => asked.text.includes("Answered: Allow once"), "the question to say it was answered");
    expect(asked.blocks).toEqual([]);
  });

  it("passes nothing on after Refuse, and Always allow stops the next question", async () => {
    const { agent, server, app } = await paired("slack-careful");
    const before = service.calls.length;
    const refusedCall = call(server, "write_note");
    await until(() => buttons(app).length === 3, "the first question");
    const first = question(app)!;
    slack.press(app, "owner", first, buttons(app)[1]!.action_id);
    const refused = await refusedCall;
    expect(refused.isError).toBe(true);
    expect(service.calls.length).toBe(before);
    await until(() => first.text.includes("Answered: Refuse"), "the first question to say it was refused");

    const allowedCall = call(server, "write_note");
    await until(() => question(app) !== first && buttons(app).length === 3, "the second question");
    slack.press(app, "owner", question(app)!, buttons(app)[2]!.action_id);
    expect((await allowedCall).content[0]!.text).toBe("did write_note");
    const view = await client.call<AccessView>("GET", `/api/agents/${agent.id}/access`);
    expect(view.connectors[0]!.categories.find((each) => each.name === "Write")).toMatchObject({ level: "allow", from: "agent" });
    expect((await call(server, "write_note")).content[0]!.text).toBe("did write_note");
    expect((await client.agent(agent.id)).pendingPermissions).toHaveLength(0);
  });
});
