import fs from "node:fs";
import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { StoredEvent } from "@catervas/core";
import { startDaemon, type AgentView, type JobDetail, type JobRunView, type LibraryConnector } from "../src/index.js";
import { Client, sleep, tempHome } from "./helpers.js";

/**
 * Levels of access on a job's screen: when a run of a job reaches a connector tool at Ask, Catervas keeps the
 * connector and category with the job, and the job's screen says "This job needs Write in notes, which is at Ask,
 * so a run waits for you there". The line goes once the level is no longer Ask, or the agent is set to Allow
 * everything. See the page "Levels of access to connectors: the screen design", section "Jobs".
 */

const TOOLS = [
  { name: "read_notes", description: "Read notes", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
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
let service: NotesService;
let notes: LibraryConnector;

async function waitFor<T>(find: () => Promise<T | undefined>, what: string, ms = 10_000): Promise<T> {
  const until = Date.now() + ms;
  for (;;) {
    const found = await find();
    if (found !== undefined) return found;
    if (Date.now() > until) throw new Error(`Timed out waiting for ${what}.`);
    await sleep(25);
  }
}

/**
 * Send one message to the connector as the agent program would from a conversation. The header that names the
 * conversation is filled in by the agent program for each conversation, so the test fills it in itself.
 */
async function send(server: Server, conversation: string, message: Record<string, unknown>): Promise<string> {
  const headers = Object.fromEntries(
    server.headers.filter((each) => each.name.toLowerCase() !== "x-catervas-conversation").map((each) => [each.name, each.value]),
  );
  const response = await fetch(server.url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers, "x-catervas-conversation": conversation },
    body: JSON.stringify({ jsonrpc: "2.0", ...message }),
  });
  return response.text();
}

const call = (server: Server, conversation: string, tool: string) =>
  send(server, conversation, { id: 3, method: "tools/call", params: { name: tool, arguments: { title: "Lunch" } } });

/** The question Catervas asks about a connector tool, once it shows. */
function question(agentId: string, after: number) {
  return waitFor(async () => {
    const events = await client.events(agentId, after);
    const asked = events.find(
      (each): each is StoredEvent & { event: { type: "permission.request" } } =>
        each.event.type === "permission.request" && each.event.id.startsWith("catervas-ask-"),
    );
    return asked?.event;
  }, "the question about the tool");
}

/** An agent with the notes connector, running, and the connector as its agent program was given it. */
async function agentWithNotes(name: string): Promise<{ agent: AgentView; server: Server; chat: string }> {
  const agent = await client.createAgent({ name, start: false });
  await client.call("POST", `/api/agents/${agent.id}/connectors`, { connectorId: notes.id });
  await client.call("POST", `/api/agents/${agent.id}/start`);
  const session = await client.newSession(agent.id);
  const [server] = JSON.parse(await client.ask(agent.id, session.id, "connectors")) as Server[];
  // The agent program lists the tools first, as a real one does, so Catervas learns from their hints that this one writes.
  await send(server!, session.id, { id: 2, method: "tools/list" });
  return { agent, server: server!, chat: session.id };
}

/** A job of the agent whose one step waits until it is stopped, and its run, once the run has a conversation. */
async function hangingRun(agent: AgentView, name: string): Promise<{ job: JobDetail; run: JobRunView }> {
  const job = await client.call<JobDetail>("POST", `/api/agents/${agent.id}/jobs`, {
    name,
    schedule: { days: [1, 2, 3, 4, 5], time: "09:00" },
    steps: [{ key: "a", kind: "task", title: "Write the note", instructions: "Write the lunch note.\nfake: hang" }],
  });
  await client.call("POST", `/api/jobs/${job.id}/run`);
  const run = await waitFor(async () => {
    const [newest] = await client.call<JobRunView[]>("GET", `/api/jobs/${job.id}/runs`);
    return newest && newest.state === "running" && newest.sessionIds.length > 0 ? newest : undefined;
  }, "the run's conversation");
  return { job, run };
}

const needs = async (jobId: string) => (await client.call<JobDetail>("GET", `/api/jobs/${jobId}`)).accessNeeds;

beforeAll(async () => {
  service = new NotesService();
  await service.start();
  home = tempHome();
  client = new Client(await startDaemon({ home, port: 0, loadTimeoutMs: 3000 }));
  notes = await client.call("POST", "/api/connectors", { kind: "http", name: "notes", url: `${service.origin}/mcp` });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  await service.stop();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("the line on a job's screen about levels of access", () => {
  it("says nothing before a run has asked, and names the category once a run asks about it", async () => {
    const { agent, server } = await agentWithNotes("Lunch Writer");
    const { job, run } = await hangingRun(agent, "Lunch note");
    expect(await needs(job.id)).toEqual([]);

    // A tool at Always allow asks nothing, so it adds no line.
    expect(await call(server, run.sessionIds[0]!, "read_notes")).toContain("did read_notes");
    expect(await needs(job.id)).toEqual([]);

    const before = (await client.events(agent.id)).length;
    const waiting = call(server, run.sessionIds[0]!, "write_note");
    const asked = await question(agent.id, before);
    // The line is there while the run waits, which is when the person needs it.
    expect(await needs(job.id)).toEqual([{ connector: "notes", title: "notes", category: "Write" }]);
    await client.call("POST", `/api/agents/${agent.id}/permissions/${asked.id}`, { optionId: "allow" });
    expect(await waiting).toContain("did write_note");
    // Allow once leaves the level at Ask, so the next run waits again and the line stays.
    expect(await needs(job.id)).toEqual([{ connector: "notes", title: "notes", category: "Write" }]);

    // A second question about the same category keeps one line, and the question itself still works.
    const later = (await client.events(agent.id)).length;
    const again = call(server, run.sessionIds[0]!, "write_note");
    const second = await question(agent.id, later);
    await client.call("POST", `/api/agents/${agent.id}/permissions/${second.id}`, { optionId: "allow" });
    expect(await again).toContain("did write_note");
    expect(await needs(job.id)).toEqual([{ connector: "notes", title: "notes", category: "Write" }]);
  });

  it("goes once the level is Always allow or Denied, and comes back when it is Ask again", async () => {
    const { agent, server } = await agentWithNotes("Note Keeper");
    const { job, run } = await hangingRun(agent, "Keep notes");
    const before = (await client.events(agent.id)).length;
    const waiting = call(server, run.sessionIds[0]!, "write_note");
    const asked = await question(agent.id, before);
    await client.call("POST", `/api/agents/${agent.id}/permissions/${asked.id}`, { optionId: "always" });
    await waiting;
    // The third answer set Write to Always allow, so a run no longer waits there.
    expect(await needs(job.id)).toEqual([]);
    await client.call("PUT", `/api/agents/${agent.id}/access/notes`, { levels: { Write: "denied" } });
    expect(await needs(job.id)).toEqual([]);
    await client.call("PUT", `/api/agents/${agent.id}/access/notes`, { levels: { Write: "ask" } });
    expect(await needs(job.id)).toEqual([{ connector: "notes", title: "notes", category: "Write" }]);
    // An agent set to Allow everything is never asked about connector tools, so its jobs never wait there.
    await client.call("PATCH", `/api/agents/${agent.id}`, { approvals: "auto-all" });
    expect(await needs(job.id)).toEqual([]);
  });

  it("keeps nothing for a question asked in the agent's own conversation, outside any run", async () => {
    const { agent, server, chat } = await agentWithNotes("Desk Helper");
    const { job } = await hangingRun(agent, "Desk tidy");
    const before = (await client.events(agent.id)).length;
    const waiting = call(server, chat, "write_note");
    const asked = await question(agent.id, before);
    await client.call("POST", `/api/agents/${agent.id}/permissions/${asked.id}`, { optionId: "allow" });
    await waiting;
    expect(await needs(job.id)).toEqual([]);
  });
});
