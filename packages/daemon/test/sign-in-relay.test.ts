import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AgentView, LibraryConnector } from "../src/index.js";
import { OUTLOOK_READ_SCOPE } from "../src/outlook-calendar.js";
import type { OwnAppView } from "../src/own-apps.js";
import { FakeMicrosoft, FakeRelay } from "./fakes.js";
import { Client, boot, tempHome } from "./helpers.js";

/*
 * Every sign-in through catervas.com (owner, 27 November 2026). Catervas on a person's own computer carries no app
 * of its own with Microsoft, Google, Slack or GitHub; it signs people in through Catervas's sign-in relay, which
 * holds Catervas's apps, unless the person registered an app of their own. Here the relay is a stand-in in front of
 * Microsoft's stand-in, and each agent signs in to its Outlook connector.
 */

let client: Client;
let microsoft: FakeMicrosoft;
let relay: FakeRelay;
let home: string;
let outlookConnector: LibraryConnector;
let googleConnector: LibraryConnector;

/** Follow the browser's way from the first page to Catervas's own "Connected" page, one redirect at a time. */
async function follow(start: string): Promise<{ text: string; went: string[] }> {
  const went: string[] = [];
  let at = start;
  for (let step = 0; step < 6; step++) {
    went.push(at);
    const response = await fetch(at, { redirect: "manual" });
    const next = response.headers.get("location");
    if (!next) return { text: await response.text(), went };
    at = new URL(next, at).href;
  }
  throw new Error(`Too many redirects: ${went.join(" → ")}`);
}

/** An agent with the Outlook connector, started so that it can be handed the connector. */
async function agentWithOutlook(): Promise<AgentView> {
  const agent = await client.createAgent({ start: false });
  await client.call("POST", `/api/agents/${agent.id}/connectors`, { connectorId: outlookConnector.id });
  return client.call<AgentView>("POST", `/api/agents/${agent.id}/start`);
}

async function signIn(agent: AgentView, as = "alice") {
  const { url } = await client.call<{ url: string }>("POST", `/api/agents/${agent.id}/connectors/outlook/sign-in`);
  return { url, ...(await follow(`${url}&login=${as}`)) };
}

/** Whether the agent's Outlook connector is signed in, and whether its sign-in ended. */
const outlook = async (agent: AgentView) => {
  const found = (await client.agent(agent.id)).connectors.find((each) => each.name === "outlook")!;
  return { signedIn: found.signedIn, ended: found.signInLapsed === true };
};

let rpcId = 0;
/** Read the agent's calendars with its Outlook connector: the answer, or the error the agent is told. */
async function read(agent: AgentView): Promise<{ error?: string }> {
  const session = await client.newSession(agent.id);
  const servers = JSON.parse(await client.ask(agent.id, session.id, "connectors"));
  const server = servers.find((each: { url: string }) => each.url.endsWith("/outlook"));
  const response = await fetch(server.url, {
    method: "POST",
    headers: { authorization: server.headers[0].value, "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "tools/call", params: { name: "list_calendars", arguments: {} } }),
  });
  const body = (await response.json()) as { result: { isError?: boolean; content: { text: string }[] } };
  return body.result.isError ? { error: body.result.content[0]!.text } : {};
}

const bootOptions = () => ({ microsoft: { ...microsoft.endpoints, serviceOrigin: microsoft.origin }, signInRelay: relay.origin });

beforeAll(async () => {
  microsoft = new FakeMicrosoft();
  await microsoft.start();
  relay = new FakeRelay(microsoft);
  await relay.start();
  // Microsoft's stand-in is where Graph is, but this Catervas has no app of its own with Microsoft: the relay has.
  home = tempHome();
  client = await boot(home, undefined, bootOptions());
  outlookConnector = await client.call<LibraryConnector>("POST", "/api/connectors", {
    kind: "http",
    name: "outlook",
    url: microsoft.graphUrl,
    signIn: true,
    microsoft: { scopes: [OUTLOOK_READ_SCOPE], service: "calendar" },
  });
  googleConnector = await client.call<LibraryConnector>("POST", "/api/connectors", {
    kind: "http",
    name: "google-calendar",
    url: "https://www.googleapis.com/calendar/v3",
    signIn: true,
    google: { scopes: ["https://www.googleapis.com/auth/calendar.readonly"], service: "calendar" },
  });
  for (const account of ["alice", "bob", "carol", "dave"]) {
    microsoft.profiles.set(account, { displayName: account, mail: `${account}@contoso.com`, userPrincipalName: `${account}@contoso.com` });
    microsoft.setCalendars(account, [
      {
        id: `${account}-main`,
        name: "Calendar",
        isDefaultCalendar: true,
        owner: { name: account, address: `${account}@contoso.com` },
        events: [{ id: `${account}-standup`, subject: "Stand-up", start: "2026-12-01T09:00:00", end: "2026-12-01T09:15:00", daily: 30 }],
      },
    ]);
  }
});

afterAll(async () => {
  await client.destroyAll();
  await relay.stop();
  await microsoft.stop();
});

describe("signing in through catervas.com", () => {
  it("says which services the relay can sign people in to, beside the person's own apps", async () => {
    const apps = await client.call<OwnAppView[]>("GET", "/api/own-apps");
    expect(apps.map((app) => [app.provider, app.ready, app.relay])).toEqual([
      ["microsoft", false, true],
      ["google", false, false],
      ["slack", false, false],
      ["github", false, false],
    ]);
  });

  it("goes through the relay with a challenge only this Catervas can answer, and comes back signed in", async () => {
    const agent = await agentWithOutlook();
    const { url, text, went } = await signIn(agent);
    const asked = new URL(url);
    expect(asked.origin + asked.pathname).toBe(`${relay.origin}/start`);
    expect(asked.searchParams.get("provider")).toBe("microsoft");
    expect(asked.searchParams.get("scope")).toContain("offline_access");
    expect(asked.searchParams.get("return")).toBe(`${client.daemon.url}/api/oauth/callback`);
    expect(asked.searchParams.get("challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // The browser went to Microsoft with the relay's app, never Catervas's own.
    expect(went.some((step) => step.startsWith(microsoft.endpoints.authorizationEndpoint))).toBe(true);
    expect(text).toContain("Connected");
    expect(await outlook(agent)).toMatchObject({ signedIn: true, ended: false });
    // The sign-in made through the relay reads Microsoft Graph directly, from this computer.
    expect(await read(agent)).toEqual({});
  });

  it("renews the sign-in through the relay, which adds Catervas's app secret", async () => {
    const agent = await agentWithOutlook();
    await signIn(agent, "bob");
    const before = relay.renewals;
    microsoft.expireAccess();
    expect(await read(agent)).toEqual({});
    expect(relay.renewals).toBe(before + 1);
    expect((await outlook(agent)).signedIn).toBe(true);
  });

  it("keeps the sign-in when catervas.com cannot renew it, and carries on once it can", async () => {
    const agent = await agentWithOutlook();
    await signIn(agent, "carol");
    relay.mode = "down";
    try {
      microsoft.expireAccess();
      // The relay says what went wrong on its side, and Catervas passes that on.
      expect((await read(agent)).error).toContain("catervas.com did not renew this sign-in: Microsoft could not be reached.");
      expect(await outlook(agent)).toMatchObject({ signedIn: true, ended: false });
    } finally {
      relay.mode = "ok";
    }
    expect(await read(agent)).toEqual({});
  });

  it("sends the same random installation number with every sign-in and renewal, for the relay to count by", async () => {
    const agent = await agentWithOutlook();
    await signIn(agent, "alice");
    microsoft.expireAccess();
    await read(agent);
    const installation = relay.starts.at(-1)!.get("installation");
    expect(installation).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(relay.installations.length).toBeGreaterThan(1);
    expect(new Set(relay.installations)).toEqual(new Set([installation]));
  });

  it("lets the sign-in go when Microsoft itself refuses it", async () => {
    const agent = await agentWithOutlook();
    await signIn(agent, "dave");
    microsoft.endSignIns("dave");
    microsoft.expireAccess();
    // The agent is told it is not signed in, and the person signs in again.
    expect((await read(agent)).error).toMatch(/not signed in to outlook/);
    expect((await outlook(agent)).signedIn).toBe(false);
  });

  it("asks for an app of the person's own where the relay is not ready for a service", async () => {
    const agent = await client.createAgent({ start: false });
    await client.call("POST", `/api/agents/${agent.id}/connectors`, { connectorId: googleConnector.id });
    await expect(client.call("POST", `/api/agents/${agent.id}/connectors/google-calendar/sign-in`)).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("needs an app of your own with Google"),
    });
  });
  // Last of these, because catervas.com asks this copy of Catervas to wait ten minutes before it renews again.
  it("says what catervas.com said when it refuses a renewal, keeps the sign-in, and waits as long as it asked", async () => {
    const agent = await agentWithOutlook();
    await signIn(agent, "bob");
    relay.mode = "too-many";
    try {
      microsoft.expireAccess();
      expect((await read(agent)).error).toContain("renewed its sign-ins too often today");
      expect(await outlook(agent)).toMatchObject({ signedIn: true, ended: false });
      // catervas.com asked for ten minutes: the next reads do not ask it again meanwhile.
      const asked = relay.renewals;
      expect((await read(agent)).error).toContain("renewed its sign-ins too often today");
      expect(relay.renewals).toBe(asked);
    } finally {
      relay.mode = "ok";
    }
  });
});

describe("the person's own app instead of the relay", () => {
  it("signs in with the person's own app when they registered one, straight to Microsoft", async () => {
    const agent = await agentWithOutlook();
    await client.call<OwnAppView>("PUT", "/api/own-apps/microsoft", { clientId: microsoft.clientId });
    try {
      const { url } = await client.call<{ url: string }>("POST", `/api/agents/${agent.id}/connectors/outlook/sign-in`);
      expect(url.startsWith(microsoft.endpoints.authorizationEndpoint)).toBe(true);
      expect(new URL(url).searchParams.get("client_id")).toBe(microsoft.clientId);
      expect((await follow(`${url}&login=alice`)).text).toContain("Connected");
      // When the person's own app is taken away, the relay cannot renew a sign-in made with it: they are asked to sign in again, once.
      await client.call("DELETE", "/api/own-apps/microsoft");
      microsoft.expireAccess();
      await read(agent);
      expect(await outlook(agent)).toMatchObject({ signedIn: false, ended: true });
    } finally {
      await client.call("DELETE", "/api/own-apps/microsoft").catch(() => undefined);
    }
  });
});

describe("asking the relay what it is ready for", () => {
  it("answers everyone who asks while the first question is on its way, and asks again only when the answer is old", async () => {
    const { SignInRelay } = await import("../src/sign-in-relay.js");
    let asked = 0;
    let clock = 0;
    let release: () => void = () => undefined;
    const send = async () => {
      asked++;
      await new Promise<void>((settle) => {
        release = settle;
      });
      return Response.json({ microsoft: true, google: false, slack: false, github: null });
    };
    const one = new SignInRelay("https://relay.example", send, () => clock);
    const first = one.apps();
    const second = one.apps();
    release();
    expect((await first).microsoft).toBe(true);
    expect((await second).microsoft).toBe(true);
    expect(asked).toBe(1);
    clock += 6 * 60_000;
    const later = one.apps();
    release();
    await later;
    expect(asked).toBe(2);
  });
});

// Run last: it restarts Catervas.
describe("an agent's Outlook connector signed in through catervas.com", () => {
  it("asks the person to sign in once, and never again on later reads, renewals, trouble at catervas.com or a restart", async () => {
    // A fresh start, so that the wait catervas.com asked for in an earlier test does not hold here.
    await client.daemon.close();
    client = await boot(home, undefined, bootOptions());
    const agent = await agentWithOutlook();
    const { url, text } = await signIn(agent, "alice");
    expect(new URL(url).origin).toBe(relay.origin);
    expect(text).toContain("Connected");
    const starts = relay.starts.length;
    const expectSignedIn = async () => expect(await outlook(agent)).toEqual({ signedIn: true, ended: false });

    // Read after read, the calendar is read with the same sign-in.
    for (let visit = 0; visit < 3; visit++) {
      expect(await read(agent)).toEqual({});
      await expectSignedIn();
    }
    // Microsoft's short-lived key runs out: Catervas renews it through catervas.com by itself.
    const renewals = relay.renewals;
    microsoft.expireAccess();
    expect(await read(agent)).toEqual({});
    expect(relay.renewals).toBe(renewals + 1);
    // catervas.com cannot renew it for a while: the agent is told it could not read, but the sign-in is kept.
    relay.mode = "down";
    try {
      microsoft.expireAccess();
      expect((await read(agent)).error).toMatch(/did not renew/);
      await expectSignedIn();
    } finally {
      relay.mode = "ok";
    }
    expect(await read(agent)).toEqual({});
    // Catervas restarts: the sign-in is still there.
    await client.daemon.close();
    client = await boot(home, undefined, bootOptions());
    // The agent is started again, so that it is handed the connector at this Catervas's new address.
    await client.call("POST", `/api/agents/${agent.id}/restart`);
    await expectSignedIn();
    expect(await read(agent)).toEqual({});
    // Not once more did the person go through catervas.com to Microsoft's sign-in page.
    expect(relay.starts.length).toBe(starts);
  });
});
