import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { STAND_IN_HEADER } from "../../daemon/src/sockets.js";
import { services } from "./worker.js";

const worker = (exports as unknown as { default: Fetcher }).default;

async function call(who: string, method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
  const response = await worker.fetch(`https://catervas.test${path}`, {
    method,
    headers: { [STAND_IN_HEADER]: who, ...(body !== undefined && { "content-type": "application/json" }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text === "" ? undefined : JSON.parse(text) };
}

// On a person's own computer a workspace has a GitHub button at the top, and its agents act as that account. The
// owner looked for it in the cloud on 6 December 2026 and did not find it.
describe("a workspace's own GitHub sign-in in the cloud", () => {
  it("is signed in by an Owner with a code, seen by everyone, and used by each agent without a sign-in of its own", async () => {
    const groupId = (await call("ada", "POST", "/api/groups", { name: "Workspace GitHub" })).body.id as string;
    await call("ada", "POST", `/api/groups/${groupId}/invitations`, { email: "bo@example.com", role: "member" });
    await call("bo", "GET", "/api/me");
    const agentId = (await call("ada", "POST", "/api/agents", { name: "Gil", harness: { id: "claude-code" }, groupId })).body.id as string;
    const stub = env.AGENTS.get(env.AGENTS.idFromName(agentId));
    expect(await stub.gitHubToken()).toBeUndefined();
    expect((await call("bo", "GET", `/api/groups/${groupId}/github`)).body).toMatchObject({ signedIn: false, login: null, repositories: [] });

    // A Member cannot sign the workspace in; an Owner can, with the code GitHub gives.
    expect((await call("bo", "POST", `/api/groups/${groupId}/github/sign-in`)).status).toBe(403);
    const begun = await call("ada", "POST", `/api/groups/${groupId}/github/sign-in`);
    expect(begun.status).toBe(201);
    expect(begun.body).toMatchObject({ userCode: "ABCD-1234", status: "waiting" });
    services.tokenAsks = 0;
    await call("ada", "GET", `/api/groups/${groupId}/github/sign-in/${begun.body.id}`);
    const done = await call("ada", "GET", `/api/groups/${groupId}/github/sign-in/${begun.body.id}`);
    expect(done.body).toMatchObject({ status: "done", login: "ada-on-github" });
    const seen = await call("bo", "GET", `/api/groups/${groupId}/github`);
    expect(seen.body).toMatchObject({ signedIn: true, login: "ada-on-github" });
    expect(JSON.stringify(seen.body)).not.toContain("ghu_");

    // The agent has no sign-in of its own, so the proxy gives it the workspace's, and the workspace's repositories.
    expect(await stub.gitHubToken()).toBe("ghu_standInTokenFromTheDeviceFlow");
    expect((await call("ada", "PUT", `/api/groups/${groupId}/github/repositories`, { repositories: ["Acme/Site", "bad name"] })).body.repositories).toEqual(["acme/site"]);
    expect(await stub.gitHubRepositories()).toEqual(["acme/site"]);
    // An agent of another workspace never gets it.
    const other = (await call("cy", "POST", "/api/groups", { name: "Elsewhere" })).body.id as string;
    expect(await env.WORKSPACES.get(env.WORKSPACES.idFromName(groupId)).gitHubTokenFor("ag_notofthisone")).toBeUndefined();
    expect(other).not.toBe(groupId);

    // Signed out, the agent has no GitHub again.
    expect((await call("ada", "DELETE", `/api/groups/${groupId}/github`)).body).toMatchObject({ signedIn: false });
    expect(await stub.gitHubToken()).toBeUndefined();
  });
});
