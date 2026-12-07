import { env, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { STAND_IN_HEADER } from "../../daemon/src/sockets.js";
import { services } from "./worker.js";

const worker = (exports as unknown as { default: Fetcher }).default;

async function call(who: string, method: string, path: string, body?: unknown): Promise<{ status: number; body: any; text: string; headers: Headers }> {
  const response = await worker.fetch(`https://catervas.test${path}`, {
    method,
    redirect: "manual",
    headers: { [STAND_IN_HEADER]: who, ...(body !== undefined && { "content-type": "application/json" }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = text === "" ? undefined : JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  return { status: response.status, body: parsed, text, headers: response.headers };
}

/** A workspace of Ada's with Bo in it as a Member. */
async function workspace(name: string): Promise<string> {
  const groupId = (await call("ada", "POST", "/api/groups", { name })).body.id as string;
  await call("ada", "POST", `/api/groups/${groupId}/invitations`, { email: "bo@example.com", role: "member" });
  await call("bo", "GET", "/api/me");
  return groupId;
}

/** The address a sign-in page sends the browser back to, read from the page's own address. */
function returnAddress(url: string, parameter: string): URL {
  const back = new URL(url).searchParams.get(parameter);
  if (!back) throw new Error(`No ${parameter} in ${url}`);
  return new URL(back);
}

// The owner found on 6 December 2026 that Visibility was offered only on a person's own computer, and asked to take
// it to production.
describe("Visibility in the cloud", () => {
  it("is offered, and answers its routes inside the workspace with the same rights as on a person's own computer", async () => {
    expect((await call("ada", "GET", "/api/host")).body).toMatchObject({ visibility: true });
    const groupId = await workspace("Visibility here");
    const view = await call("bo", "GET", `/api/groups/${groupId}/visibility`);
    expect(view.status).toBe(200);
    // Catervas's relay has no Google app in this test, and the cloud offers no apps of a person's own.
    expect(view.body.google).toMatchObject({ connected: false, way: "none" });
    expect(view.body.ai).toMatchObject({ connected: false });
    // The route to Claude through the workspace's agent is not offered in the cloud.
    expect(view.body.ai.claude.available).toBe(false);

    // A Member writes the brand; only an Owner connects a service.
    const saved = await call("bo", "PUT", `/api/groups/${groupId}/visibility/brand`, { name: "Acme Tea", otherNames: ["acme.example"], competitors: ["Other Tea"] });
    expect(saved.status).toBe(200);
    expect((await call("bo", "POST", `/api/groups/${groupId}/visibility/openrouter`)).status).toBe(403);
    expect((await call("bo", "POST", `/api/groups/${groupId}/visibility/connect`)).status).toBe(403);
    // Someone outside the workspace reaches nothing of it.
    expect((await call("cy", "GET", `/api/groups/${groupId}/visibility`)).status).toBe(403);
  });

  it("connects OpenRouter with the browser coming back inside the workspace, once", async () => {
    const groupId = await workspace("Visibility OpenRouter");
    const begun = await call("ada", "POST", `/api/groups/${groupId}/visibility/openrouter`);
    expect(begun.status).toBe(200);
    expect(begun.body.url).toMatch(/^https:\/\/openrouter\.test\/auth\?/);
    const back = returnAddress(begun.body.url, "callback_url");
    expect(back.origin).toBe("https://catervas.test");
    expect(back.pathname).toMatch(new RegExp(`^/api/groups/${groupId}/visibility/openrouter/back/[\\w-]+$`));

    // Only an Owner's browser completes it, and only with OpenRouter's code.
    expect((await call("bo", "GET", `${back.pathname}?code=good-code`)).status).toBe(403);
    services.openRouterAsks.length = 0;
    const done = await call("ada", "GET", `${back.pathname}?code=good-code`);
    expect(done.status).toBe(200);
    expect(done.text).toContain("OpenRouter is connected to Visibility");
    expect(services.openRouterAsks).toHaveLength(1);
    expect(services.openRouterAsks[0]).toMatchObject({ code: "good-code", code_challenge_method: "S256" });
    expect((await call("ada", "GET", `/api/groups/${groupId}/visibility`)).body.ai).toMatchObject({ connected: true, keyWay: "sign-in" });
    // The key never reaches the dashboard.
    expect(JSON.stringify((await call("ada", "GET", `/api/groups/${groupId}/visibility`)).body)).not.toContain("sk-or-v1");

    // The same state again is refused: it was good once.
    const again = await call("ada", "GET", `${back.pathname}?code=good-code`);
    expect(again.text).toContain("Not connected");
  });

  it("signs in to Google's Search Console through Catervas's sign-in relay, back to the workspace", async () => {
    services.relayApps = { google: true, cloudflare: false };
    try {
      const groupId = await workspace("Visibility Google");
      expect((await call("ada", "GET", `/api/groups/${groupId}/visibility`)).body.google.way).toBe("relay");
      const begun = await call("ada", "POST", `/api/groups/${groupId}/visibility/connect`);
      expect(begun.status).toBe(200);
      const start = new URL(begun.body.url);
      expect(start.origin + start.pathname).toBe("https://auth.catervas.com/start");
      expect(start.searchParams.get("provider")).toBe("google");
      expect(start.searchParams.get("scope")).toContain("webmasters.readonly");
      const back = new URL(start.searchParams.get("return")!);
      expect(back.href).toBe(`https://catervas.test/api/groups/${groupId}/oauth/callback`);

      // The relay sends the browser back with its one-time hand-over code and the state; a Member's browser cannot use it.
      const state = start.searchParams.get("state")!;
      expect((await call("bo", "GET", `${back.pathname}?state=${state}&code=relay-code`)).status).toBe(403);
      services.relayCollects.length = 0;
      const done = await call("ada", "GET", `${back.pathname}?state=${state}&code=relay-code`);
      expect(done.text).toContain("Google Search Console is now signed in");
      expect(services.relayCollects).toHaveLength(1);
      expect((await call("ada", "GET", `/api/groups/${groupId}/visibility`)).body.google).toMatchObject({ connected: true });

      // From then on the workspace wakes now and then to read its numbers, with no timer of its own.
      const wakes = await runInDurableObject(env.WORKSPACES.get(env.WORKSPACES.idFromName(groupId)), async (instance) =>
        (instance as unknown as { workspace: { store: { wakeups(scope: string): { key: string; at: number }[] } } }).workspace.store.wakeups("visibility"),
      );
      expect(wakes.map((wake) => wake.key)).toEqual(["tick"]);
      expect(wakes[0]!.at).toBeGreaterThan(Date.now());
    } finally {
      services.relayApps = { google: false, cloudflare: false };
    }
  });

  it("connects a person's own WordPress account, and keeps the password out of the address bar", async () => {
    const groupId = await workspace("Visibility WordPress");
    const site = await call("ada", "PUT", `/api/groups/${groupId}/visibility/publishing`, { way: "wordpress", siteUrl: "https://wp.test" });
    expect(site.status).toBe(200);
    const begun = await call("ada", "POST", `/api/groups/${groupId}/visibility/wordpress/connect`);
    expect(begun.status).toBe(200);
    const back = returnAddress(begun.body.url, "success_url");
    expect(back.pathname).toMatch(new RegExp(`^/api/groups/${groupId}/visibility/wordpress/back/[\\w-]+$`));

    const password = encodeURIComponent("abcd efgh ijkl mnop qrst uvwx");
    const first = await call("ada", "GET", `${back.pathname}?user_login=ada&password=${password}&site_url=https%3A%2F%2Fwp.test`);
    expect(first.status).toBe(303);
    expect(first.headers.get("location")).toBe(back.pathname);
    const page = await call("ada", "GET", back.pathname);
    expect(services.wordpressChecks).toContain("ada:abcdefghijklmnopqrstuvwx");
    expect(page.text).toContain("WordPress is connected as Ada Writer");
    expect((await call("ada", "GET", `/api/groups/${groupId}/visibility/wordpress`)).body.me).toMatchObject({ name: "Ada Writer", canPublish: true });
    // Each person connects their own account: Bo has none.
    expect((await call("bo", "GET", `/api/groups/${groupId}/visibility/wordpress`)).body.me).toBeNull();
  });
});
