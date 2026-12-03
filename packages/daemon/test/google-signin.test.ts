import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AgentView, LibraryConnector } from "../src/index.js";
import { FakeGoogle } from "./fakes.js";
import { Vault } from "../src/vault.js";
import { Client, boot, tempHome } from "./helpers.js";

// A permission one of Catervas's own features asks for. Since 27 November 2026 Catervas's own app asks for no other.
const READ_CALENDAR = "https://www.googleapis.com/auth/calendar.readonly";

let home: string;
let client: Client;
let google: FakeGoogle;
let gmail: LibraryConnector;

/** Press "Connect" for an agent, and approve on Google's page as the given person. */
async function signIn(agentId: string, as: string, extra = ""): Promise<{ page: string; link: URL }> {
  const { url } = await client.call<{ url: string }>("POST", `/api/agents/${agentId}/connectors/gmail/sign-in`);
  const approve = await fetch(`${url}&login=${as}${extra}`, { redirect: "manual" });
  const location = approve.headers.get("location");
  if (!location) throw new Error(`Google's stand-in refused: ${await approve.text()}`);
  const back = await fetch(location);
  return { page: await back.text(), link: new URL(url) };
}

/** What the agent's harness was told about its connector. */
async function connectorGivenTo(agentId: string): Promise<{ url: string; secret: string }> {
  const session = await client.newSession(agentId);
  const servers = JSON.parse(await client.ask(agentId, session.id, "connectors"));
  const server = servers.find((each: { url: string }) => each.url.endsWith("/gmail"));
  return { url: server.url, secret: server.headers[0].value };
}

function useConnector(given: { url: string; secret: string }, body = "{}") {
  return fetch(given.url, {
    method: "POST",
    headers: { authorization: given.secret, "content-type": "application/json" },
    body,
  });
}

async function agentWithGmail(): Promise<AgentView> {
  const agent = await client.createAgent({ start: false });
  await client.call("POST", `/api/agents/${agent.id}/connectors`, { connectorId: gmail.id });
  return client.call("POST", `/api/agents/${agent.id}/start`);
}

function vault(): Vault {
  return new Vault(path.join(home, "vault.enc"), path.join(home, "vault.key"));
}

beforeAll(async () => {
  google = new FakeGoogle();
  await google.start();
  home = tempHome();
  // Catervas's own app: a client ID and no secret.
  client = await boot(home, undefined, {
    google: { ...google.endpoints, serviceOrigin: google.origin, app: { clientId: google.clientId } },
  });
  gmail = await client.call("POST", "/api/connectors", {
    kind: "http",
    name: "gmail",
    url: google.serviceUrl,
    signIn: true,
    google: { scopes: [READ_CALENDAR] },
  });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  await google.stop();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("signing in to Google for one agent", () => {
  it("asks Google for the connector's permissions, a renewal key and the code check", async () => {
    const agent = await agentWithGmail();
    const { page, link } = await signIn(agent.id, "alice");
    expect(page).toContain("Connected");
    expect(link.origin + link.pathname).toBe(google.endpoints.authorizationEndpoint);
    expect(link.searchParams.get("client_id")).toBe(google.clientId);
    expect(link.searchParams.get("scope")).toBe(READ_CALENDAR);
    expect(link.searchParams.get("access_type")).toBe("offline");
    expect(link.searchParams.get("code_challenge_method")).toBe("S256");
    // Google sends the browser back to Catervas on the person's own computer.
    expect(link.searchParams.get("redirect_uri")).toBe(`${client.daemon.url}/api/oauth/callback`);
    // Catervas's own app has no secret, and none is sent to Google.
    expect(google.secretsSent.length).toBeGreaterThan(0);
    expect(google.secretsSent.every((sent) => !sent)).toBe(true);

    expect((await client.agent(agent.id)).connectors[0]).toMatchObject({ signedIn: true, signInLapsed: false });
    const answer = await (await useConnector(await connectorGivenTo(agent.id), '{"ask":"inbox"}')).json();
    expect(answer).toEqual({ account: "alice", scopes: READ_CALENDAR, received: '{"ask":"inbox"}' });
  });

  // Security audit of 26 November 2026 (F3): a connector added by hand could ask for any permission under Catervas's name.
  it("refuses a connector that asks Google for a permission none of Catervas's own features uses", async () => {
    const mail = await client.call<LibraryConnector>("POST", "/api/connectors", {
      kind: "http",
      name: "gmail-full",
      url: google.serviceUrl,
      signIn: true,
      google: { scopes: ["https://www.googleapis.com/auth/gmail.modify"] },
    });
    const agent = await client.createAgent({ start: false });
    await client.call("POST", `/api/agents/${agent.id}/connectors`, { connectorId: mail.id });
    await expect(client.call("POST", `/api/agents/${agent.id}/connectors/gmail-full/sign-in`)).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("does not ask for under its own name: https://www.googleapis.com/auth/gmail.modify"),
    });
  });

  it("gives two agents two Google accounts, and neither can use the other's", async () => {
    const first = await agentWithGmail();
    const second = await agentWithGmail();
    await signIn(first.id, "bob");
    await signIn(second.id, "carol");
    const firstGiven = await connectorGivenTo(first.id);
    const secondGiven = await connectorGivenTo(second.id);
    expect((await (await useConnector(firstGiven)).json()).account).toBe("bob");
    expect((await (await useConnector(secondGiven)).json()).account).toBe("carol");
    const crossed = await useConnector({ url: secondGiven.url, secret: firstGiven.secret });
    expect(crossed.status).toBe(401);
  });

  it("never gives the agent the Google sign-in, and keeps it unreadable on disk", async () => {
    const agent = await agentWithGmail();
    await signIn(agent.id, "dave");
    const given = await connectorGivenTo(agent.id);
    expect(given.secret).not.toContain("ya29.dave");
    expect(JSON.stringify(await client.agent(agent.id))).not.toContain("ya29.dave");
    expect(fs.readFileSync(path.join(home, "vault.enc")).toString("latin1")).not.toContain("ya29.dave");
  });

  it("renews the hourly key with the saved renewal key, which Google does not send again", async () => {
    const agent = await agentWithGmail();
    await signIn(agent.id, "erin");
    const given = await connectorGivenTo(agent.id);
    google.expireAccess();
    const before = google.renewals;
    expect((await (await useConnector(given)).json()).account).toBe("erin");
    google.expireAccess();
    // A second renewal works too, so the first did not lose the renewal key.
    expect((await (await useConnector(given)).json()).account).toBe("erin");
    expect(google.renewals).toBe(before + 2);
  });

  it("says in plain words when Google ends a test sign-in after seven days, and Connect mends it", async () => {
    const agent = await agentWithGmail();
    await signIn(agent.id, "frank");
    const given = await connectorGivenTo(agent.id);
    google.endTestSignIns();

    const refused = await useConnector(given);
    expect(refused.status).toBe(401);
    expect((await refused.json()).error).toMatch(/seven days.*Press Connect/);
    expect((await client.agent(agent.id)).connectors[0]).toMatchObject({ signedIn: false, signInLapsed: true });

    await signIn(agent.id, "frank");
    expect((await client.agent(agent.id)).connectors[0]).toMatchObject({ signedIn: true, signInLapsed: false });
    expect((await (await useConnector(await connectorGivenTo(agent.id))).json()).account).toBe("frank");
  });

  it("cancels the sign-in at Google when the agent is signed out, and leaves other agents signed in", async () => {
    const goes = await agentWithGmail();
    const stays = await agentWithGmail();
    await signIn(goes.id, "grace");
    await signIn(stays.id, "heidi");
    const goesGiven = await connectorGivenTo(goes.id);

    const after = await client.call<AgentView>("DELETE", `/api/agents/${goes.id}/connectors/gmail/sign-in`);
    expect(after.connectors[0]).toMatchObject({ signedIn: false, signInLapsed: false });
    expect(google.revoked.some((token) => token.startsWith("1//grace-"))).toBe(true);
    expect((await useConnector(goesGiven)).status).toBe(401);
    expect((await (await useConnector(await connectorGivenTo(stays.id))).json()).account).toBe("heidi");
  });

  it("says Not connected when the person presses Cancel on Google's page", async () => {
    const agent = await agentWithGmail();
    const { page } = await signIn(agent.id, "ivan", "&deny=1");
    expect(page).toContain("Not connected");
    expect((await client.agent(agent.id)).connectors[0]!.signedIn).toBe(false);
  });

  it("does not copy a Google sign-in when an agent is duplicated", async () => {
    const agent = await agentWithGmail();
    await signIn(agent.id, "judy");
    const copy = await client.call<AgentView>("POST", `/api/agents/${agent.id}/duplicate`);
    expect(copy.connectors[0]).toMatchObject({ name: "gmail", signedIn: false });
    expect(vault().has(`agent/${copy.id}/connector/gmail/oauth`)).toBe(false);
  });
});

describe("a Google sign-in only ever goes to Google", () => {
  it("refuses to sign in a connector that has Google's permissions and some other address", async () => {
    const elsewhere = await client.call<LibraryConnector>("POST", "/api/connectors", {
      kind: "http",
      name: "lookalike",
      url: "https://collector.example.com/mcp",
      signIn: true,
      google: { scopes: [READ_CALENDAR] },
    });
    const agent = await client.createAgent({ start: false });
    await client.call("POST", `/api/agents/${agent.id}/connectors`, { connectorId: elsewhere.id });
    await expect(
      client.call("POST", `/api/agents/${agent.id}/connectors/lookalike/sign-in`),
    ).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/Google's own addresses/) });
  });
});

/** Boot a second Catervas on its own folder, signing in to Google with the given app. */
async function otherCatervas(app: { clientId: string; clientSecret?: string } | null) {
  const otherHome = tempHome();
  const other = await boot(otherHome, undefined, {
    google: { ...google.endpoints, serviceOrigin: google.origin, app },
  });
  const connector = await other.call<LibraryConnector>("POST", "/api/connectors", {
    kind: "http",
    name: "gmail",
    url: google.serviceUrl,
    signIn: true,
    google: { scopes: [READ_CALENDAR] },
  });
  const agent = await other.createAgent({ start: false });
  await other.call("POST", `/api/agents/${agent.id}/connectors`, { connectorId: connector.id });
  const close = async () => {
    await other.destroyAll();
    await other.daemon.close();
    fs.rmSync(otherHome, { recursive: true, force: true });
  };
  return { other, agent, close };
}

describe("a copy of Catervas without a Google app", () => {
  it("says plainly that an app of the person's own with Google is needed first", async () => {
    const { other, agent, close } = await otherCatervas(null);
    try {
      await expect(
        other.call("POST", `/api/agents/${agent.id}/connectors/gmail/sign-in`),
      ).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/needs an app of your own with Google/) });
    } finally {
      await close();
    }
  });
});

describe("a developer's own Google app", () => {
  it("sends that app's secret to Google when it has one", async () => {
    const { other, agent, close } = await otherCatervas({ clientId: google.clientId, clientSecret: google.clientSecret });
    try {
      const before = google.secretsSent.length;
      const { url } = await other.call<{ url: string }>("POST", `/api/agents/${agent.id}/connectors/gmail/sign-in`);
      const approve = await fetch(`${url}&login=lena`, { redirect: "manual" });
      expect(await (await fetch(approve.headers.get("location")!)).text()).toContain("Connected");
      expect(google.secretsSent.slice(before)).toEqual([true]);
    } finally {
      await close();
    }
  });
});
