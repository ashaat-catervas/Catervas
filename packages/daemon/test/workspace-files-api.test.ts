import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, type GroupView, type WorkspaceFileSummary } from "../src/index.js";
import { Client, PNG, tempHome } from "./helpers.js";

let home: string;
let client: Client;
let billing: GroupView;
let website: GroupView;

/** A request the way the dashboard sends one, with the answer left unread. */
function raw(method: string, route: string, body?: Uint8Array, type = "image/png"): Promise<Response> {
  return fetch(client.daemon.url + route, {
    method,
    headers: { authorization: `Bearer ${client.daemon.token}`, ...(body && { "content-type": type }) },
    body,
  });
}

async function upload(groupId: string, name: string, bytes: Uint8Array, type = "image/png"): Promise<WorkspaceFileSummary> {
  const response = await raw("POST", `/api/groups/${groupId}/files?name=${encodeURIComponent(name)}`, bytes, type);
  expect(response.status).toBe(201);
  return response.json();
}

beforeAll(async () => {
  home = tempHome();
  client = new Client(await startDaemon({ home, port: 0 }));
  billing = await client.call("POST", "/api/groups", { name: "billing" });
  website = await client.call("POST", "/api/groups", { name: "website" });
});

afterAll(async () => {
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("a workspace's pictures, from the dashboard", () => {
  it("takes a picture and gives it back byte for byte", async () => {
    const made = await upload(billing.id, "dot.png", PNG);
    expect(made).toMatchObject({ name: "dot.png", type: "image/png", width: 1, height: 1, addedBy: null });
    const got = await raw("GET", `/api/groups/${billing.id}/files/${made.id}`);
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("image/png");
    expect(got.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect(Buffer.from(await got.arrayBuffer())).toEqual(PNG);
    expect(await client.call("GET", `/api/groups/${billing.id}/files`)).toEqual([made]);
  });

  it("sends headers that stop an SVG from running anything", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><script>alert(1)</script></svg>');
    const made = await upload(billing.id, "x.svg", svg, "image/svg+xml");
    const got = await raw("GET", `/api/groups/${billing.id}/files/${made.id}`);
    expect(got.headers.get("content-type")).toBe("image/svg+xml");
    expect(got.headers.get("content-security-policy")).toBe("default-src 'none'; style-src 'unsafe-inline'; sandbox");
    expect(got.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("keeps the type it read from the bytes, whatever the browser called it", async () => {
    expect((await upload(billing.id, "dot.gif", PNG, "image/gif")).type).toBe("image/png");
  });

  it("refuses what is not a picture, with a sentence", async () => {
    const before = await client.call<unknown[]>("GET", `/api/groups/${billing.id}/files`);
    const words = await raw("POST", `/api/groups/${billing.id}/files?name=notes.png`, Buffer.from("words"));
    expect(words.status).toBe(415);
    expect((await words.json()).error).toMatch(/PNG, JPEG, WebP, GIF/);
    const json = await fetch(`${client.daemon.url}/api/groups/${billing.id}/files`, {
      method: "POST",
      headers: { authorization: `Bearer ${client.daemon.token}`, "content-type": "application/json" },
      body: JSON.stringify({ name: "dot.png" }),
    });
    expect(json.status).toBe(415);
    expect(await client.call("GET", `/api/groups/${billing.id}/files`)).toEqual(before);
  });

  it("refuses a picture over 20 MB", async () => {
    const response = await raw("POST", `/api/groups/${billing.id}/files?name=huge.png`, Buffer.concat([PNG, Buffer.alloc(20 * 1024 * 1024)]));
    expect(response.status).toBe(413);
    expect((await response.json()).error).toMatch(/20 MB/);
  });

  it("does not give one workspace's file to another", async () => {
    const made = await upload(billing.id, "dot.png", PNG);
    expect((await raw("GET", `/api/groups/${website.id}/files/${made.id}`)).status).toBe(404);
    expect((await raw("GET", `/api/groups/grp_nope/files/${made.id}`)).status).toBe(404);
    expect((await raw("GET", `/api/groups/grp_nope/files`)).status).toBe(404);
    expect((await raw("POST", `/api/groups/grp_nope/files?name=dot.png`, PNG)).status).toBe(404);
  });

  it("says so when the picture is gone from disk", async () => {
    const made = await upload(billing.id, "lost.png", PNG);
    fs.rmSync(path.join(home, "files", billing.id, made.id));
    const got = await raw("GET", `/api/groups/${billing.id}/files/${made.id}`);
    expect(got.status).toBe(404);
    expect((await got.json()).error).toMatch(/no longer on this computer/);
  });

  it("refuses a request without the dashboard's secret", async () => {
    expect((await fetch(`${client.daemon.url}/api/groups/${billing.id}/files`)).status).toBe(401);
  });

  it("deletes a workspace's files with the workspace", async () => {
    const made = await upload(website.id, "dot.png", PNG);
    expect(fs.existsSync(path.join(home, "files", website.id, made.id))).toBe(true);
    await client.call("DELETE", `/api/groups/${website.id}`);
    expect(fs.existsSync(path.join(home, "files", website.id))).toBe(false);
    expect((await raw("GET", `/api/groups/${website.id}/files/${made.id}`)).status).toBe(404);
  });
});
