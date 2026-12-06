import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { StoredEvent } from "@catervas/core";
import { KEEP_CHARS, KEEP_WHOLE_MS, shortenText, shortenValue } from "../src/history-trim.js";
import { Client, boot, tempHome } from "./helpers.js";

/**
 * Old tool output is shortened (owner, 6 December 2026): once nobody has used a conversation for 30 days, each long
 * text in its tool calls keeps only its start and its end. Messages stay whole.
 */

let home: string;
let client: Client;

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

const DAY = 24 * 60 * 60 * 1000;
const long = (letter: string) => `${letter.repeat(KEEP_CHARS)}${"m".repeat(20_000)}${letter.toUpperCase().repeat(KEEP_CHARS)}`;

describe("shortening a long text", () => {
  it("keeps the start and the end, and says how much was taken out", () => {
    const text = long("a");
    const short = shortenText(text);
    expect(short.startsWith("a".repeat(KEEP_CHARS))).toBe(true);
    expect(short.endsWith("A".repeat(KEEP_CHARS))).toBe(true);
    expect(short).toContain("20,000 characters taken out, because this conversation was not used for 30 days");
    expect(short.length).toBeLessThan(KEEP_CHARS * 2 + 200);
  });

  it("leaves a short text, and the shape of a tool's input, as they were", () => {
    expect(shortenText("ls -la")).toBe("ls -la");
    const input = { file_path: "src/app.ts", content: long("c"), lines: [1, 2] };
    const short = shortenValue(input) as typeof input;
    expect(short.file_path).toBe("src/app.ts");
    expect(short.lines).toEqual([1, 2]);
    expect(short.content.length).toBeLessThan(KEEP_CHARS * 2 + 200);
  });
});

describe("the history of a conversation nobody used for 30 days", () => {
  const ownEvents = async (agentId: string, sessionId: string) => (await client.events(agentId)).filter((stored) => stored.sessionId === sessionId);
  // The adapter keeps what the harness gave as the tool's output under "raw".
  const outputs = (events: StoredEvent[]) =>
    events.flatMap((stored) => {
      const output = stored.event.type === "tool.update" ? (stored.event.output as { raw?: unknown } | undefined) : undefined;
      return typeof output?.raw === "string" ? [output.raw] : [];
    });
  const messages = (events: StoredEvent[]) => events.flatMap((stored) => (stored.event.type === "message.delta" ? [stored.event.text] : []));

  it("keeps the start and the end of each long tool output, and every message whole", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    const steps = [{ title: "cat big.log", kind: "read", output: long("b") }, { title: "pwd", kind: "read", output: "/project" }];
    await client.ask(agent.id, session.id, `steps ${JSON.stringify(steps)}`);
    const before = await ownEvents(agent.id, session.id);
    expect(outputs(before)).toContain(long("b"));

    // Not yet 30 days: nothing changes.
    const early = await client.daemon.manager.historyTrim.runOnce(Date.now() + KEEP_WHOLE_MS - DAY);
    expect(early.events).toBe(0);
    expect(outputs(await ownEvents(agent.id, session.id))).toContain(long("b"));

    const done = await client.daemon.manager.historyTrim.runOnce(Date.now() + KEEP_WHOLE_MS + DAY);
    expect(done.events).toBeGreaterThanOrEqual(1);
    expect(done.savedChars).toBeGreaterThan(19_000);
    const after = await ownEvents(agent.id, session.id);
    const big = outputs(after).find((each) => each.startsWith("b".repeat(KEEP_CHARS)))!;
    expect(big.endsWith("B".repeat(KEEP_CHARS))).toBe(true);
    expect(big).toContain("characters taken out");
    expect(outputs(after)).toContain("/project");
    expect(messages(after)).toEqual(messages(before));
    expect(after.map((stored) => stored.seq)).toEqual(before.map((stored) => stored.seq));

    // A second look finds nothing left to do in it.
    expect((await client.daemon.manager.historyTrim.runOnce(Date.now() + KEEP_WHOLE_MS + 2 * DAY)).events).toBe(0);
  });

  it("looks again at a conversation used after it was shortened, 30 days after that use", async () => {
    const agent = await client.createAgent();
    const session = await client.newSession(agent.id);
    await client.ask(agent.id, session.id, `steps ${JSON.stringify([{ title: "first", kind: "read", output: long("f") }])}`);
    await client.daemon.manager.historyTrim.runOnce(Date.now() + KEEP_WHOLE_MS + DAY);
    // Used again: the new output stays whole until 30 days after this use.
    await client.ask(agent.id, session.id, `steps ${JSON.stringify([{ title: "second", kind: "read", output: long("s") }])}`);
    expect(outputs(await ownEvents(agent.id, session.id))).toContain(long("s"));
    const again = await client.daemon.manager.historyTrim.runOnce(Date.now() + KEEP_WHOLE_MS + DAY);
    expect(again.events).toBe(1);
    expect(outputs(await ownEvents(agent.id, session.id)).some((each) => each.startsWith("s".repeat(KEEP_CHARS)) && each.includes("characters taken out"))).toBe(true);
  });
});
