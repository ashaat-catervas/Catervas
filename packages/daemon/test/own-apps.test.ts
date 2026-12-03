import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AgentView, LibraryConnector } from "../src/index.js";
import { OUTLOOK_READ_SCOPE } from "../src/outlook-calendar.js";
import type { OwnAppView } from "../src/own-apps.js";
import { FakeMicrosoft } from "./fakes.js";
import { Client, boot, tempHome } from "./helpers.js";

/*
 * The Catervas people install themselves carries no app of its own with Microsoft, Google, Slack or GitHub (owner,
 * 27 November 2026). Each sign-in button is still offered; the person registers an app of their own by the steps
 * the dashboard shows, pastes its ID, and Catervas signs in with it from then on, without a restart.
 */

let client: Client;
let microsoft: FakeMicrosoft;
let agent: AgentView;

/** Whether the agent's Outlook connector is signed in. */
const outlookSignedIn = async () => (await client.agent(agent.id)).connectors.find((each) => each.name === "outlook")?.signedIn;

let rpcId = 0;
/** Read the agent's calendars with its Outlook connector: the answer, or the error the agent is told. */
async function read(): Promise<{ error?: string }> {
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

const apps = () => client.call<OwnAppView[]>("GET", "/api/own-apps");
const app = async (provider: string) => (await apps()).find((entry) => entry.provider === provider)!;

beforeAll(async () => {
  microsoft = new FakeMicrosoft();
  await microsoft.start();
  // Microsoft's stand-in, but no app with it: the person registers one.
  client = await boot(tempHome(), undefined, { microsoft: { ...microsoft.endpoints, serviceOrigin: microsoft.origin } });
  const outlook = await client.call<LibraryConnector>("POST", "/api/connectors", {
    kind: "http",
    name: "outlook",
    url: microsoft.graphUrl,
    signIn: true,
    microsoft: { scopes: [OUTLOOK_READ_SCOPE], service: "calendar" },
  });
  const made = await client.createAgent({ start: false });
  await client.call("POST", `/api/agents/${made.id}/connectors`, { connectorId: outlook.id });
  agent = await client.call<AgentView>("POST", `/api/agents/${made.id}/start`);
  microsoft.profiles.set("alice", { displayName: "Alice Martin", mail: "alice@contoso.com", userPrincipalName: "alice@contoso.com" });
  microsoft.setCalendars("alice", [
    { id: "AAMkADmain==", name: "Calendar", isDefaultCalendar: true, owner: { name: "Alice", address: "alice@contoso.com" }, events: [] },
  ]);
});

afterAll(async () => {
  await client.destroyAll();
  await microsoft.stop();
});

describe("a copy of Catervas with no app of its own", () => {
  it("has no app with any service until the person registers one", async () => {
    const list = await apps();
    expect(list.map((entry) => [entry.provider, entry.ready, entry.clientId, entry.fixed])).toEqual([
      ["microsoft", false, null, false],
      ["google", false, null, false],
      ["slack", false, null, false],
      ["github", false, null, false],
    ]);
  });

  it("gives the return addresses to register, under the localhost name Microsoft and Slack accept", async () => {
    const port = new URL(client.daemon.url).port;
    expect((await app("microsoft")).returnAddress).toBe(`http://localhost:${port}/api/oauth/callback`);
    expect((await app("slack")).returnAddress).toBe(`http://localhost:${port}/api/oauth/callback`);
    // Google lets a Desktop app come back to any port of 127.0.0.1, and GitHub's sign-in needs no address.
    expect((await app("google")).returnAddress).toBeNull();
    expect((await app("github")).returnAddress).toBeNull();
  });

  it("writes Slack's manifest with the return address, the reading permissions and PKCE switched on", async () => {
    const slack = await app("slack");
    const manifest = JSON.parse(slack.manifest!);
    expect(manifest.oauth_config.pkce_enabled).toBe(true);
    expect(manifest.oauth_config.redirect_urls).toEqual([slack.returnAddress]);
    expect(manifest.oauth_config.scopes.user).toContain("search:read");
    // A bot's permissions would make Slack refuse a sign-in from a person's own computer.
    expect(manifest.oauth_config.scopes.bot).toBeUndefined();
  });

  it("still offers the sign-ins, and says an app of the person's own is needed first", async () => {
    await expect(client.call("POST", `/api/agents/${agent.id}/connectors/outlook/sign-in`)).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("needs an app of your own with Microsoft"),
    });
    const catalog = await client.call<Array<{ name: string }>>("GET", "/api/catalog");
    expect(catalog.some((entry) => entry.name === "slack")).toBe(true);
    expect((await client.call<{ available: boolean }>("GET", "/api/github")).available).toBe(true);
    await expect(client.call("POST", "/api/github/sign-in")).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("needs an app of your own with GitHub"),
    });
  });
});

describe("registering an app of the person's own", () => {
  it("refuses an ID that does not look like the service's, with what it should look like", async () => {
    await expect(client.call("PUT", "/api/own-apps/microsoft", { clientId: "" })).rejects.toMatchObject({ status: 400 });
    await expect(client.call("PUT", "/api/own-apps/microsoft", { clientId: "1234.5678" })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("36 letters, digits and dashes"),
    });
    await expect(client.call("PUT", "/api/own-apps/slack", { clientId: "00001111-aaaa-2222-bbbb-3333cccc4444" })).rejects.toMatchObject({ status: 400 });
    await expect(client.call("PUT", "/api/own-apps/yahoo", { clientId: "x" })).rejects.toMatchObject({ status: 404 });
    expect((await app("microsoft")).ready).toBe(false);
  });

  it("asks for Google's secret too, and never gives it back", async () => {
    await expect(client.call("PUT", "/api/own-apps/google", { clientId: "1234-abc.apps.googleusercontent.com" })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("Client secret"),
    });
    const saved = await client.call<OwnAppView>("PUT", "/api/own-apps/google", {
      clientId: " 1234-abc.apps.googleusercontent.com ",
      clientSecret: "GOCSPX-abcdefghijklmnopqrstuvwxyz12",
    });
    expect(saved).toMatchObject({ provider: "google", ready: true, clientId: "1234-abc.apps.googleusercontent.com" });
    expect(JSON.stringify(await apps())).not.toContain("GOCSPX");
    await client.call("DELETE", "/api/own-apps/google");
    expect((await app("google")).ready).toBe(false);
  });

  it("signs an agent in to Outlook with the app at once, coming back to the localhost address", async () => {
    await client.call<OwnAppView>("PUT", "/api/own-apps/microsoft", { clientId: microsoft.clientId });
    expect(await app("microsoft")).toMatchObject({ ready: true, clientId: microsoft.clientId });
    const { url } = await client.call<{ url: string }>("POST", `/api/agents/${agent.id}/connectors/outlook/sign-in`);
    const asked = new URL(url).searchParams;
    expect(asked.get("client_id")).toBe(microsoft.clientId);
    expect(asked.get("redirect_uri")).toBe((await app("microsoft")).returnAddress);
    const approve = await fetch(`${url}&login=alice`, { redirect: "manual" });
    const location = approve.headers.get("location");
    expect(location).toMatch(/^http:\/\/localhost:\d+\/api\/oauth\/callback\?/);
    expect(await (await fetch(location!)).text()).toContain("Connected");
    expect(await outlookSignedIn()).toBe(true);
  });

  it("keeps a sign-in while its app is missing, and carries on once the same app is pasted again", async () => {
    // As after updating from a version with Microsoft's app built in: the sign-in is there, the app is not.
    await client.call("DELETE", "/api/own-apps/microsoft");
    microsoft.expireAccess();
    expect((await read()).error).toContain("needs an app of your own with Microsoft");
    expect(await outlookSignedIn()).toBe(true);
    await client.call<OwnAppView>("PUT", "/api/own-apps/microsoft", { clientId: microsoft.clientId });
    expect(await read()).toEqual({});
    expect(await outlookSignedIn()).toBe(true);
    expect(microsoft.renewals).toBeGreaterThan(0);
  });

  it("lets GitHub sign-in begin once its app is saved", async () => {
    await client.call<OwnAppView>("PUT", "/api/own-apps/github", { clientId: "Ov23liAbCdEf12345678" });
    expect(await app("github")).toMatchObject({ ready: true, clientId: "Ov23liAbCdEf12345678" });
  });
});

describe("an app given as a setting when Catervas starts", () => {
  it("wins over a saved one and cannot be changed from the dashboard", async () => {
    const fixed = await boot(tempHome(), undefined, { microsoft: { ...microsoft.endpoints, app: { clientId: microsoft.clientId } } });
    try {
      const list = await fixed.call<OwnAppView[]>("GET", "/api/own-apps");
      expect(list.find((entry) => entry.provider === "microsoft")).toMatchObject({ ready: true, fixed: true, clientId: microsoft.clientId });
      await expect(fixed.call("PUT", "/api/own-apps/microsoft", { clientId: "00001111-aaaa-2222-bbbb-3333cccc5555" })).rejects.toMatchObject({ status: 409 });
      await expect(fixed.call("DELETE", "/api/own-apps/microsoft")).rejects.toMatchObject({ status: 409 });
    } finally {
      await fixed.destroyAll();
    }
  });
});
