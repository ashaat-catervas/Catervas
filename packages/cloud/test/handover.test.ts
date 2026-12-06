import { env, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { STAND_IN_HEADER } from "../../daemon/src/sockets.js";
import { StandInBox } from "./stand-in-box.js";

/*
 * Card kcard_daac0ae5ee: handing a workspace over to its client in the cloud, as on a person's own computer. The
 * Owner downloads the whole workspace as one zip file, sent as it is made, then closes it with its agents.
 */
const worker = (exports as unknown as { default: Fetcher }).default;
const boxOf = (agentId: string) => StandInBox.all.get(env.AGENTS.idFromName(agentId).toString());

async function raw(who: string, method: string, path: string, body?: BodyInit, type = "application/json"): Promise<Response> {
  return worker.fetch(`https://catervas.test${path}`, { method, headers: { [STAND_IN_HEADER]: who, ...(body !== undefined && { "content-type": type }) }, ...(body !== undefined && { body }) });
}

async function call(who: string, method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
  const response = await raw(who, method, path, body === undefined ? undefined : JSON.stringify(body));
  const text = await response.text();
  return { status: response.status, body: text === "" ? undefined : JSON.parse(text) };
}

/** Every file in a stored zip, by its name, read from its list at the end. */
function unzip(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const found = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const offset = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
    found.set(name, bytes.subarray(start, start + size));
    at += 46 + nameLength + extra + comment;
  }
  return found;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

let made = 0;
/** A workspace of Ada's, with Bo as a Member, a page, a card with a file, and an agent that has run. */
async function workspace() {
  const name = `Client ${++made}`;
  const group = (await call("ada", "POST", "/api/groups", { name })).body.id as string;
  await call("bo", "GET", "/api/me");
  expect((await call("ada", "POST", `/api/groups/${group}/invitations`, { email: "bo@example.com", role: "member" })).status).toBe(201);
  const page = (await call("ada", "POST", `/api/groups/${group}/items`, { kind: "page", name: "Brief" })).body;
  await call("ada", "PUT", `/api/items/${page.id}/content`, { content: { markdown: "# Brief\n\nA new shop front.", blocks: null }, revision: page.revision });
  const card = (await call("ada", "POST", `/api/groups/${group}/kanban/cards`, { title: "Send the logo files" })).body;
  const attached = await raw("ada", "POST", `/api/groups/${group}/kanban/cards/${card.id}/files?name=logo-notes.txt`, "Use the dark logo.", "application/octet-stream");
  expect(attached.status).toBeLessThan(300);
  const agent = (await call("ada", "POST", "/api/agents", { name: "Gus", harness: { id: "goose" }, groupId: group })).body.id as string;
  expect((await call("ada", "POST", `/api/agents/${agent}/start`)).status).toBeLessThan(300);
  return { group, name, agent };
}

describe("handing a workspace over to its client, in the cloud", () => {
  it("is offered on this host", async () => {
    expect((await call("ada", "GET", "/api/host")).body).toMatchObject({ handover: true, exports: false });
  });

  it("gives an Owner the whole workspace as one zip file, with its files, people and manifest, and refuses a Member", async () => {
    const { group, name } = await workspace();
    expect((await raw("bo", "GET", `/api/groups/${group}/export/download`)).status).toBe(403);

    const response = await raw("ada", "GET", `/api/groups/${group}/export/download`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="${name.replace(/\s/g, "-")}-${new Date().toISOString().slice(0, 10)}.zip"`);
    const files = unzip(new Uint8Array(await response.arrayBuffer()));
    expect([...files.keys()]).toEqual(expect.arrayContaining(["README.txt", "board.md", "people.csv", "catervas.json", "pages/Brief.md", "files/logo-notes.txt", "manifest.json"]));
    expect([...files.keys()].at(-1)).toBe("manifest.json");
    const text = (path: string) => new TextDecoder().decode(files.get(path));
    expect(text("pages/Brief.md")).toContain("A new shop front.");
    expect(text("board.md")).toContain("Send the logo files");
    expect(text("files/logo-notes.txt")).toBe("Use the dark logo.");
    expect(text("people.csv")).toContain("ada@example.com");
    expect(text("people.csv")).toContain("bo@example.com");
    // The manifest lists every other file, the workspace's own files among them, with the checksum of what was sent.
    const manifest = JSON.parse(text("manifest.json")) as { files: { path: string; bytes: number; sha256: string }[] };
    expect(manifest.files.map((file) => file.path).sort()).toEqual([...files.keys()].filter((path) => path !== "manifest.json").sort());
    const listed = manifest.files.find((file) => file.path === "files/logo-notes.txt")!;
    expect(listed.sha256).toBe(await sha256(files.get("files/logo-notes.txt")!));
    // Nothing secret goes in it.
    expect([...files.values()].some((bytes) => new TextDecoder().decode(bytes).includes("sk-ant-"))).toBe(false);
  });

  it("refuses, in plain words, a workspace with more text than one file can hold", async () => {
    const { group } = await workspace();
    const answer = await env.WORKSPACES.get(env.WORKSPACES.idFromName(group)).handoverExport([], 10);
    expect(answer).toEqual({ refused: { status: 413, message: expect.stringContaining("too much text to download as one file") } });
  });

  it("closes the workspace for an Owner only: its agents with their containers and storage, its files, and every row", async () => {
    const { group, agent } = await workspace();
    expect(boxOf(agent)?.running).toBe(true);
    expect((await call("bo", "POST", `/api/groups/${group}/close`)).status).toBe(403);

    expect((await call("ada", "POST", `/api/groups/${group}/close`)).status).toBe(204);
    expect((await call("ada", "GET", "/api/groups")).body.map((each: { id: string }) => each.id)).not.toContain(group);
    expect((await call("ada", "GET", "/api/agents")).body.map((each: { id: string }) => each.id)).not.toContain(agent);
    expect(boxOf(agent)?.running).toBe(false);
    // Every row of it in the account database is gone.
    for (const [table, column] of [["workspaces", "id"], ["memberships", "workspace_id"], ["invitations", "workspace_id"], ["agents", "workspace_id"]]) {
      const row = await env.ACCOUNTS.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).bind(group).first<{ n: number }>();
      expect(row?.n, table).toBe(0);
    }
    // The workspace's files and the agent's saves in R2 are gone.
    expect((await env.FILES.list({ prefix: `workspaces/${group}/` })).objects).toEqual([]);
    expect((await env.FILES.list({ prefix: `agents/${agent}/` })).objects).toEqual([]);
    // Both objects hold nothing.
    await runInDurableObject(env.AGENTS.get(env.AGENTS.idFromName(agent)), async (_instance, state) => {
      expect([...(await state.storage.list()).keys()]).toEqual([]);
      expect(await state.storage.getAlarm()).toBeNull();
    });
    await runInDurableObject(env.WORKSPACES.get(env.WORKSPACES.idFromName(group)), async (_instance, state) => {
      expect([...(await state.storage.list()).keys()]).toEqual([]);
      expect(await state.storage.getAlarm()).toBeNull();
    });
  });

  it("finishes a close that stopped halfway when it is asked again", async () => {
    const { group, agent } = await workspace();
    // The agent's object and the workspace's object were emptied, and then the close stopped: the account database
    // still holds the agent and the workspace.
    await env.AGENTS.get(env.AGENTS.idFromName(agent)).forget();
    await env.WORKSPACES.get(env.WORKSPACES.idFromName(group)).forget();
    expect(await env.ACCOUNTS.prepare(`SELECT id FROM workspaces WHERE id = ?`).bind(group).first()).not.toBeNull();

    expect((await call("ada", "POST", `/api/groups/${group}/close`)).status).toBe(204);
    expect((await call("ada", "GET", "/api/groups")).body.map((each: { id: string }) => each.id)).not.toContain(group);
    const row = await env.ACCOUNTS.prepare(`SELECT COUNT(*) AS n FROM agents WHERE id = ?`).bind(agent).first<{ n: number }>();
    expect(row?.n).toBe(0);
  });

  // Card kcard_5d718d3e25: until the close is asked again, the lists leave the emptied workspace out, rather than
  // failing for every person in it.
  it("leaves a workspace emptied by a close that stopped halfway out of the lists", async () => {
    const kept = (await call("ada", "POST", "/api/groups", { name: `Kept ${++made}` })).body.id as string;
    const { group, agent } = await workspace();
    await env.AGENTS.get(env.AGENTS.idFromName(agent)).forget();
    await env.WORKSPACES.get(env.WORKSPACES.idFromName(group)).forget();
    expect(await env.ACCOUNTS.prepare(`SELECT id FROM workspaces WHERE id = ?`).bind(group).first()).not.toBeNull();

    for (const who of ["ada", "bo"]) {
      const listed = await call(who, "GET", "/api/groups");
      expect(listed.status).toBe(200);
      expect(listed.body.map((each: { id: string }) => each.id)).not.toContain(group);
      const goals = await call(who, "GET", "/api/goals");
      expect(goals.status).toBe(200);
      expect(goals.body.map((each: { groupId: string }) => each.groupId)).not.toContain(group);
      for (const list of ["/api/jobs", "/api/agents", "/api/approvals", "/api/notices", "/api/first-use"]) {
        expect({ list, status: (await call(who, "GET", list)).status }).toEqual({ list, status: 200 });
      }
    }
    expect((await call("ada", "GET", "/api/groups")).body.map((each: { id: string }) => each.id)).toContain(kept);
    expect((await call("ada", "GET", "/api/goals")).body.map((each: { groupId: string }) => each.groupId)).toContain(kept);
    // The object itself answers that it holds no workspace to list.
    await runInDurableObject(env.WORKSPACES.get(env.WORKSPACES.idFromName(group)), async (instance) => {
      expect(await (instance as unknown as { listedView(): Promise<unknown> }).listedView()).toBeNull();
    });

    expect((await call("ada", "POST", `/api/groups/${group}/close`)).status).toBe(204);
    expect(await env.ACCOUNTS.prepare(`SELECT id FROM workspaces WHERE id = ?`).bind(group).first()).toBeNull();
  });
});
