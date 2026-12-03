import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { StoredEvent } from "@catervas/core";
import { Client, boot, sleep, tempHome } from "./helpers.js";

let home: string;
let client: Client;

beforeEach(async () => {
  home = tempHome();
  client = await boot(home);
});

afterEach(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

interface Part {
  events: StoredEvent[];
  more: boolean;
}

const history = (agentId: string, sessionId: string, before?: number) =>
  client.call<Part>("GET", `/api/agents/${agentId}/sessions/${sessionId}/history${before ? `?before=${before}` : ""}`);

/** What the person wrote, in the order it is in the events. */
const written = (events: StoredEvent[]) =>
  events.flatMap(({ event }) => (event.type === "message.delta" && event.role === "user" ? [event.text] : []));

describe("a conversation's history", () => {
  it("is given a few turns at a time, the latest first", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    for (let turn = 1; turn <= 12; turn += 1) await client.ask(agent.id, session.id, `message ${turn}`);
    const all = (await client.events(agent.id)).filter((stored) => stored.sessionId === session.id);

    const latest = await history(agent.id, session.id);
    // Ten whole turns, starting with the message that began the first of them.
    expect(written(latest.events)).toEqual(Array.from({ length: 10 }, (_, index) => `message ${index + 3}`));
    expect(latest.events.at(-1)?.event).toEqual({ type: "turn.end", reason: "done" });
    expect(latest.more).toBe(true);

    const earlier = await history(agent.id, session.id, latest.events[0]!.seq);
    expect(written(earlier.events)).toEqual(["message 1", "message 2"]);
    expect(earlier.more).toBe(false);
    // The two parts together are the whole conversation, with nothing twice.
    expect([...earlier.events, ...latest.events]).toEqual(all);
  });

  it("gives all of a short conversation at once", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, "hello");
    const all = (await client.events(agent.id)).filter((stored) => stored.sessionId === session.id);
    expect(await history(agent.id, session.id)).toEqual({ events: all, more: false });
  });

  it("holds only one conversation", async () => {
    const agent = await client.createAgent();
    const first = await client.newSession(agent.id);
    const second = await client.newSession(agent.id);
    await client.ask(agent.id, first.id, "in the first");
    await client.ask(agent.id, second.id, "in the second");
    expect(written((await history(agent.id, first.id)).events)).toEqual(["in the first"]);
    expect(written((await history(agent.id, second.id)).events)).toEqual(["in the second"]);
  });

  it("gives fewer turns when they are long, but never cuts one", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    // Each turn is over 700 events, so two fit in one part and three do not.
    let ended = 0;
    for (let turn = 1; turn <= 3; turn += 1) {
      await client.prompt(agent.id, session.id, "stream 700 0");
      for (;;) {
        const last = (await history(agent.id, session.id)).events.at(-1)!;
        if (last.event.type === "turn.end" && last.seq > ended) {
          ended = last.seq;
          break;
        }
        await sleep(25);
      }
    }

    const latest = await history(agent.id, session.id);
    expect(written(latest.events)).toHaveLength(2);
    expect(latest.events[0]!.event).toMatchObject({ type: "message.delta", role: "user" });
    expect(latest.more).toBe(true);

    const earlier = await history(agent.id, session.id, latest.events[0]!.seq);
    expect(written(earlier.events)).toHaveLength(1);
    expect(earlier.more).toBe(false);
  });
});

describe("the live stream, asked for no history", () => {
  it("sends only what happens from then on, and says where that starts", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, "first");
    const before = (await client.events(agent.id)).at(-1)!.seq;

    const received: { type: string; seq?: number; from?: number }[] = [];
    const socket = new WebSocket(`ws://127.0.0.1:${client.daemon.port}/api/stream`, {
      headers: { authorization: `Bearer ${client.daemon.token}` },
    });
    socket.on("message", (data) => received.push(JSON.parse(data.toString())));
    await new Promise((resolve) => socket.once("open", resolve));
    socket.send(JSON.stringify({ type: "subscribe", agentId: agent.id }));

    await client.ask(agent.id, session.id, "second");
    await sleep(100);
    socket.close();

    expect(received.find((message) => message.type === "subscribed")?.from).toBe(before);
    const seqs = received.filter((message) => message.type === "event").map((message) => message.seq);
    expect(seqs).toEqual([1, 2, 3, 4, 5].map((step) => before + step));
  });
});
