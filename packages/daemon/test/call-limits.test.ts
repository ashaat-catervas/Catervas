import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CallLimits, LONGEST_WAIT_MS } from "../src/call-limits.js";
import { GitHub, SHARED_GITHUB_SIGN_INS } from "../src/github.js";
import type { AgentView, LibraryConnector } from "../src/index.js";
import { OUTLOOK_READ_SCOPE } from "../src/outlook-calendar.js";
import type { Secrets } from "../src/vault.js";
import { FakeGitHub, FakeMicrosoft } from "./fakes.js";
import { Client, boot, tempHome } from "./helpers.js";

/*
 * Catervas's limits on calls to the services it reaches with Catervas's own apps (owner, 27 November 2026). Over
 * the minute's limit, a call waits its turn; over the day's, it is refused with when it can call again. GitHub
 * sign-ins with Catervas's own app, which GitHub limits for everyone together, are limited for each copy of Catervas.
 */

/** A clock the tests move by hand, and a wait that moves it instead of waiting. */
function clock() {
  let now = Date.UTC(2026, 11, 1, 9, 0, 0);
  const waits: number[] = [];
  return {
    now: () => now,
    sleep: async (ms: number) => {
      waits.push(ms);
      now += ms;
    },
    pass: (ms: number) => {
      now += ms;
    },
    waits,
  };
}

describe("counting calls", () => {
  it("lets a call wait for its turn when the minute's calls are made, rather than refusing it", async () => {
    const time = clock();
    const limits = new CallLimits({ limits: { google: { perMinute: 2 } }, now: time.now, sleep: time.sleep });
    await limits.run("google", "one", async () => "ok");
    time.pass(20_000);
    await limits.run("google", "one", async () => "ok");
    await limits.run("google", "one", async () => "ok");
    // The first call's place frees 60 seconds after it, which is 40 seconds from now.
    expect(time.waits).toEqual([40_000]);
  });

  it("refuses a call over the day's limit, says when it can call again, and lets it once 24 hours have passed", async () => {
    const time = clock();
    const limits = new CallLimits({ limits: { microsoft: { perDay: 3 } }, now: time.now, sleep: time.sleep });
    for (let i = 0; i < 3; i++) await limits.run("microsoft", "one", async () => "ok");
    await expect(limits.run("microsoft", "one", async () => "ok")).rejects.toMatchObject({
      status: 429,
      message: expect.stringMatching(/3 calls to Microsoft with this sign-in in the last 24 hours.*from 09:00 UTC/),
    });
    time.pass(24 * 60 * 60_000);
    await expect(limits.run("microsoft", "one", async () => "ok")).resolves.toBe("ok");
  });

  it("counts each sign-in on its own", async () => {
    const time = clock();
    const limits = new CallLimits({ limits: { microsoft: { perDay: 1 } }, now: time.now, sleep: time.sleep });
    await limits.run("microsoft", "one", async () => "ok");
    await expect(limits.run("microsoft", "two", async () => "ok")).resolves.toBe("ok");
    await expect(limits.run("google", "one", async () => "ok")).resolves.toBe("ok");
  });

  it("makes only as many calls at the same moment as the service allows", async () => {
    const limits = new CallLimits({ limits: { "slack-messages": { perMinute: 10, atOnce: 1 } } });
    let running = 0;
    let most = 0;
    const call = async () => {
      running++;
      most = Math.max(most, running);
      await new Promise((settle) => setTimeout(settle, 10));
      running--;
    };
    await Promise.all([1, 2, 3].map(() => limits.run("slack-messages", "one", call)));
    expect(most).toBe(1);
  });

  it("refuses rather than leaves a call waiting longer than an agent's tool may take, and says how long to wait", async () => {
    const time = clock();
    const limits = new CallLimits({ limits: { slack: { perMinute: 1 } }, now: time.now, sleep: time.sleep });
    await limits.run("slack", "one", async () => "ok");
    time.pass(5_000);
    await expect(limits.run("slack", "one", async () => "ok")).rejects.toMatchObject({
      status: 429,
      message: expect.stringContaining("waiting its turn with Slack: it may make 1 call a minute with this sign-in. Ask again in 55 seconds."),
    });
    expect(time.waits).toEqual([]);
    time.pass(20_000);
    await expect(limits.run("slack", "one", async () => "ok")).resolves.toBe("ok");
    expect(Math.max(...time.waits)).toBeLessThanOrEqual(LONGEST_WAIT_MS);
  });
});

describe("an agent's Outlook calendar over its limit", () => {
  let microsoft: FakeMicrosoft;
  let client: Client;

  beforeAll(async () => {
    microsoft = new FakeMicrosoft();
    await microsoft.start();
    client = await boot(tempHome(), undefined, {
      microsoft: { ...microsoft.endpoints, serviceOrigin: microsoft.origin },
      signInRelay: null,
      callLimits: { limits: { microsoft: { perDay: 6 } } },
    });
    microsoft.profiles.set("alice", { displayName: "alice", mail: "alice@contoso.com", userPrincipalName: "alice@contoso.com" });
    microsoft.setCalendars("alice", [
      {
        id: "alice-main",
        name: "Calendar",
        isDefaultCalendar: true,
        owner: { name: "alice", address: "alice@contoso.com" },
        events: [{ id: "alice-standup", subject: "Stand-up", start: "2026-12-01T09:00:00", end: "2026-12-01T09:15:00", daily: 30 }],
      },
    ]);
  });

  afterAll(async () => {
    await client.destroyAll();
    await microsoft.stop();
  });

  it("stops calling Microsoft and says why, and the sign-in is kept", async () => {
    await client.call("PUT", "/api/own-apps/microsoft", { clientId: microsoft.clientId });
    const outlook = await client.call<LibraryConnector>("POST", "/api/connectors", {
      kind: "http",
      name: "outlook",
      url: microsoft.graphUrl,
      signIn: true,
      microsoft: { scopes: [OUTLOOK_READ_SCOPE], service: "calendar" },
    });
    const made = await client.createAgent({ start: false });
    await client.call("POST", `/api/agents/${made.id}/connectors`, { connectorId: outlook.id });
    const agent = await client.call<AgentView>("POST", `/api/agents/${made.id}/start`);
    const { url } = await client.call<{ url: string }>("POST", `/api/agents/${agent.id}/connectors/outlook/sign-in`);
    let at = `${url}&login=alice`;
    for (let step = 0; step < 6; step++) {
      const response = await fetch(at, { redirect: "manual" });
      const next = response.headers.get("location");
      if (!next) break;
      at = new URL(next, at).href;
    }
    // The agent reads its calendars until the day's limit is reached.
    const session = await client.newSession(agent.id);
    const servers = JSON.parse(await client.ask(agent.id, session.id, "connectors"));
    const server = servers.find((each: { url: string }) => each.url.endsWith("/outlook"));
    const errors: string[] = [];
    for (let call = 1; call <= 12 && errors.length === 0; call++) {
      const response = await fetch(server.url, {
        method: "POST",
        headers: { authorization: server.headers[0].value, "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: call, method: "tools/call", params: { name: "list_calendars", arguments: {} } }),
      });
      const body = (await response.json()) as { result: { isError?: boolean; content: { text: string }[] } };
      if (body.result.isError) errors.push(body.result.content[0]!.text);
    }
    expect(errors.join(" ")).toContain("6 calls to Microsoft with this sign-in in the last 24 hours");
    expect((await client.agent(agent.id)).connectors.find((each) => each.name === "outlook")?.signedIn).toBe(true);
  });
});

describe("GitHub sign-ins with Catervas's own app", () => {
  let github: FakeGitHub;
  const secrets = new Map<string, string>();
  const vault: Secrets = {
    get: (name) => secrets.get(name),
    has: (name) => secrets.has(name),
    set: (name, value) => void secrets.set(name, value),
    removePrefix: () => undefined,
  };
  const store = { listAccounts: () => [], saveAccount: () => undefined, deleteAccount: () => undefined };

  beforeAll(async () => {
    github = new FakeGitHub();
    await github.start();
  });

  afterAll(async () => {
    await github.stop();
  });

  it("starts only a few in an hour and in a day, because GitHub limits them for everyone together", async () => {
    const time = clock();
    const one = new GitHub({ clientId: "test-client", sharedApp: () => true, webUrl: github.origin, apiUrl: github.origin, now: time.now }, store, vault);
    for (let i = 0; i < SHARED_GITHUB_SIGN_INS.perHour; i++) await one.begin();
    await expect(one.begin()).rejects.toMatchObject({ status: 429, message: expect.stringContaining("in the last hour") });
    time.pass(60 * 60_000 + 1);
    for (let i = SHARED_GITHUB_SIGN_INS.perHour; i < SHARED_GITHUB_SIGN_INS.perDay; i++) await one.begin();
    await expect(one.begin()).rejects.toMatchObject({ status: 429, message: expect.stringContaining("in the last 24 hours") });
  });

  it("does not limit sign-ins with the person's own GitHub app", async () => {
    const own = new GitHub({ clientId: "test-client", sharedApp: () => false, webUrl: github.origin, apiUrl: github.origin }, store, vault);
    for (let i = 0; i < SHARED_GITHUB_SIGN_INS.perDay + 1; i++) await own.begin();
  });
});
