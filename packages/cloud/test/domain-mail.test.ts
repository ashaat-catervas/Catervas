import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { STAND_IN_HEADER } from "../../daemon/src/sockets.js";
import { services } from "./worker.js";

const worker = (exports as unknown as { default: Fetcher }).default;

async function call(who: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: any; text: string }> {
  const response = await worker.fetch(`https://catervas.test${path}`, {
    method,
    redirect: "manual",
    headers: { ...(who && { [STAND_IN_HEADER]: who }), ...(body !== undefined && { "content-type": "application/json" }), ...headers },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = text === "" ? undefined : JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  return { status: response.status, body: parsed, text };
}

/** A workspace of Ada's with Bo in it as a Member. */
async function workspace(name: string): Promise<string> {
  const groupId = (await call("ada", "POST", "/api/groups", { name })).body.id as string;
  await call("ada", "POST", `/api/groups/${groupId}/invitations`, { email: "bo@example.com", role: "member" });
  await call("bo", "GET", "/api/me");
  return groupId;
}

const email = (subject: string) => ["From: Dana <dana@example.com>", "To: support@agents.acme.com", `Subject: ${subject}`, "Content-Type: text/plain", "", `About ${subject}.`, ""].join("\r\n");

// The owner found on 6 December 2026 that the Email place was offered only on a person's own computer, and chose how
// the cloud hears of new mail: the receiving program in the person's Cloudflare account sends a notice at once.
describe("email with a workspace's own domains in the cloud", () => {
  it("signs in to Cloudflare through the relay, places the program with the push address, and collects each email on its notice", async () => {
    services.relayApps = { google: false, cloudflare: true };
    try {
      expect((await call("ada", "GET", "/api/host")).body).toMatchObject({ email: true });
      const groupId = await workspace("Mail here");
      // The Outlook part is not offered in the cloud; the domains part is.
      expect((await call("bo", "GET", `/api/groups/${groupId}/email`)).body).toMatchObject({ offered: false, signedIn: false });
      expect((await call("bo", "GET", `/api/groups/${groupId}/email/domains`)).body).toMatchObject({ offered: true, signedIn: false, domains: [] });

      // Only an Owner signs the workspace in, and the browser comes back inside the workspace.
      expect((await call("bo", "POST", `/api/groups/${groupId}/email/domains/sign-in`)).status).toBe(403);
      const begun = await call("ada", "POST", `/api/groups/${groupId}/email/domains/sign-in`);
      expect(begun.status).toBe(200);
      const start = new URL(begun.body.url);
      expect(start.origin + start.pathname).toBe("https://auth.catervas.com/start");
      expect(start.searchParams.get("provider")).toBe("cloudflare");
      const back = new URL(start.searchParams.get("return")!);
      expect(back.href).toBe(`https://catervas.test/api/groups/${groupId}/oauth/callback`);
      const done = await call("ada", "GET", `${back.pathname}?state=${start.searchParams.get("state")}&code=relay-code`);
      expect(done.text).toContain("Cloudflare");
      expect((await call("ada", "GET", `/api/groups/${groupId}/email/domains`)).body.signedIn).toBe(true);

      // Adding a domain places the receiving program, which is told where to send its notices.
      const added = await call("ada", "POST", `/api/groups/${groupId}/email/domains`, { name: "agents.acme.com" });
      expect(added.status).toBe(201);
      expect(added.body.domains[0]).toMatchObject({ name: "agents.acme.com", status: "ready", live: true });
      const [scriptName, script] = [...services.cloudflare.scripts.entries()].find(([name]) => name.includes(groupId.toLowerCase().replace(/[^a-z0-9]/g, "")))!;
      const accountId = "acct-1";
      expect(script.push).toBe(`https://catervas.test/api/mail-in/${groupId}/${accountId}`);
      const alias = await call("ada", "POST", `/api/groups/${groupId}/email/domains/${added.body.domains[0].id}/aliases`, { name: "support", readers: null });
      expect(alias.status).toBe(201);
      expect([...services.cloudflare.rules.values()]).toContainEqual({ zone: "zone-acme", address: "support@agents.acme.com", script: scriptName });

      // An email arrives: the program keeps it and sends its notice, with no sign-in, only the program's secret.
      services.cloudflare.mailbox.set("m-1", { to: "support@agents.acme.com", from: "dana@example.com", at: Date.now(), raw: email("The invoice") });
      const path = new URL(script.push!).pathname;
      expect((await call(null, "POST", path, { type: "new", id: "m-1" }, { authorization: "Bearer wrong" })).status).toBe(401);
      expect((await call(null, "POST", `/api/mail-in/grp_nothere/${accountId}`, {}, { authorization: `Bearer ${script.key}` })).status).toBe(401);
      expect(services.cloudflare.mailbox.has("m-1")).toBe(true);
      expect((await call(null, "POST", path, { type: "new", id: "m-1" }, { authorization: `Bearer ${script.key}` })).status).toBe(204);
      // Collected and deleted from the mailbox at once.
      expect(services.cloudflare.mailbox.has("m-1")).toBe(false);
      const aliasId = (await call("ada", "GET", `/api/groups/${groupId}/email/domains`)).body.domains[0].aliases[0].id as string;
      const list = await call("ada", "GET", `/api/groups/${groupId}/email/aliases/${aliasId}/messages`);
      expect(list.body.emails).toEqual([expect.objectContaining({ subject: "The invoice", unread: true, address: "support@agents.acme.com" })]);
      const read = await call("ada", "GET", `/api/groups/${groupId}/email/domain-messages/${list.body.emails[0].id}`);
      expect(read.body.text).toContain("About The invoice.");
      // A Member does not open the workspace's mail.
      expect((await call("bo", "GET", `/api/groups/${groupId}/email/aliases/${aliasId}/messages`)).status).toBe(403);
    } finally {
      services.relayApps = { google: false, cloudflare: false };
    }
  });

  it("keeps a large email within what a cloud object's row can hold", async () => {
    services.relayApps = { google: false, cloudflare: true };
    try {
      const groupId = await workspace("Large mail");
      const begun = await call("ada", "POST", `/api/groups/${groupId}/email/domains/sign-in`);
      const start = new URL(begun.body.url);
      await call("ada", "GET", `/api/groups/${groupId}/oauth/callback?state=${start.searchParams.get("state")}&code=relay-code`);
      const added = await call("ada", "POST", `/api/groups/${groupId}/email/domains`, { name: "big.acme.com" });
      await call("ada", "POST", `/api/groups/${groupId}/email/domains/${added.body.domains[0].id}/aliases`, { name: "files", readers: null });
      const script = [...services.cloudflare.scripts.values()].find((each) => each.push?.includes(groupId))!;
      const words = "word ".repeat(700_000);
      services.cloudflare.mailbox.set("m-big", { to: "files@big.acme.com", from: "dana@example.com", at: Date.now(), raw: email("A long one").replace("About A long one.", words) });
      expect((await call(null, "POST", new URL(script.push!).pathname, {}, { authorization: `Bearer ${script.key}` })).status).toBe(204);
      expect(services.cloudflare.mailbox.has("m-big")).toBe(false);
      const list = await call("ada", "GET", `/api/groups/${groupId}/email/aliases/all/messages`);
      expect(list.body.emails).toHaveLength(1);
      const read = await call("ada", "GET", `/api/groups/${groupId}/email/domain-messages/${list.body.emails[0].id}`);
      // The email of 3.5 MB is kept without its raw form, which a row of 2 MB cannot hold, and with the start of its text.
      expect(read.body.subject).toBe("A long one");
      expect(read.body.text.length).toBeLessThan(450_000);
    } finally {
      services.relayApps = { google: false, cloudflare: false };
    }
  });
});
