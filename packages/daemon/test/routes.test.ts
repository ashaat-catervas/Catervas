import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, type Daemon } from "../src/index.js";
import { RouteTable } from "../src/routes.js";
import { PNG, tempHome } from "./helpers.js";

describe("a table of routes", () => {
  it("finds the route of a call and the parts of its path", () => {
    const table = new RouteTable();
    table.get("/api/groups/:id/files/:fileId", async () => "one");
    table.post("/api/groups/:id/files", async () => "two");
    const found = table.match("GET", "/api/groups/grp_1/files/file%201");
    expect(found?.route.path).toBe("/api/groups/:id/files/:fileId");
    expect(found?.params).toEqual({ id: "grp_1", fileId: "file 1" });
    expect(table.match("HEAD", "/api/groups/grp_1/files/f")?.route.method).toBe("GET");
    expect(table.match("GET", "/api/groups//files/f")).toBeNull();
    expect(table.match("GET", "/api/elsewhere")).toBeNull();
    // A path that is there, called the wrong way, is not the same as no path at all.
    expect(table.match("DELETE", "/api/groups/grp_1/files")?.route.path).toBe("");
  });

  it("refuses a route described twice", () => {
    const table = new RouteTable();
    table.get("/api/x", async () => 1);
    expect(() => table.get("/api/x", async () => 2)).toThrow(/twice/);
  });
});

describe("the daemon's routes answered without its web server", () => {
  let home: string;
  let daemon: Daemon;

  beforeAll(async () => {
    home = tempHome();
    daemon = await startDaemon({ home, port: 0, keyStore: null });
  });
  afterAll(async () => {
    await daemon.close();
    fs.rmSync(home, { recursive: true, force: true });
  });

  /** The same call made to the web server and to `answer`, which must give the same answer. */
  async function both(route: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }[]> {
    const signed = { authorization: `Bearer ${daemon.token}`, ...(init.headers as Record<string, string>) };
    const answers = [
      await fetch(daemon.url + route, { ...init, headers: signed }),
      await daemon.answer(new Request(`http://worker.example${route}`, { ...init, headers: signed })),
    ];
    return Promise.all(
      answers.map(async (answer) => {
        const text = await answer.text();
        const type = answer.headers.get("content-type") ?? "";
        return { status: answer.status, body: type.includes("json") ? JSON.parse(text) : text };
      }),
    );
  }

  const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  it("gives the same answers to reading calls", async () => {
    for (const route of ["/api/health", "/api/agents", "/api/groups", "/api/harnesses"]) {
      const [server, worker] = await both(route);
      expect(worker).toEqual(server);
      expect(server!.status).toBe(200);
    }
  });

  it("makes a workspace and keeps a picture through either, and each reads what the other wrote", async () => {
    const made = await daemon.answer(
      new Request("http://worker.example/api/groups", { method: "POST", headers: { authorization: `Bearer ${daemon.token}`, "content-type": "application/json" }, body: JSON.stringify({ name: "Made by a worker" }) }),
    );
    expect(made.status).toBe(201);
    const group = (await made.json()) as { id: string };
    const picture = await daemon.answer(
      new Request(`http://worker.example/api/groups/${group.id}/files?name=dot.png`, {
        method: "POST",
        headers: { authorization: `Bearer ${daemon.token}`, "content-type": "image/png" },
        body: PNG,
      }),
    );
    expect(picture.status).toBe(201);
    const file = (await picture.json()) as { id: string };
    const [server, worker] = await both(`/api/groups/${group.id}/files`);
    expect(worker).toEqual(server);
    expect((server!.body as { id: string }[]).map((each) => each.id)).toEqual([file.id]);
    const bytes = await fetch(`${daemon.url}/api/groups/${group.id}/files/${file.id}`, { headers: { authorization: `Bearer ${daemon.token}` } });
    expect(Buffer.from(await bytes.arrayBuffer())).toEqual(PNG);
  });

  it("gives the same refusals: a broken rule, a missing thing, a wrong kind of call and no sign-in", async () => {
    const [badServer, badWorker] = await both("/api/groups", json({ name: 5 }));
    expect(badServer!.status).toBe(400);
    expect(badWorker).toEqual(badServer);
    const [missingServer, missingWorker] = await both("/api/agents/ag_nobody");
    expect(missingServer!.status).toBe(404);
    expect(missingWorker).toEqual(missingServer);
    const unsigned = await daemon.answer(new Request("http://worker.example/api/agents"));
    expect(unsigned.status).toBe(401);
    expect(await unsigned.json()).toEqual(
      await (await fetch(`${daemon.url}/api/agents`)).json(),
    );
    const wrongKind = await daemon.answer(new Request("http://worker.example/api/health", { method: "DELETE" }));
    expect(wrongKind.status).toBe(405);
    expect((await daemon.answer(new Request("http://worker.example/api/nothing-here", { headers: { authorization: `Bearer ${daemon.token}` } }))).status).toBe(404);
  });

  it("refuses a picture over 20 MB with the same sentence", async () => {
    const groups = (await (await daemon.answer(new Request("http://worker.example/api/groups", { headers: { authorization: `Bearer ${daemon.token}` } }))).json()) as { id: string }[];
    const [server, worker] = await both(`/api/groups/${groups[0]!.id}/files?name=huge.png`, {
      method: "POST",
      headers: { "content-type": "image/png" },
      body: Buffer.concat([PNG, Buffer.alloc(20 * 1024 * 1024)]),
    });
    expect(server!.status).toBe(413);
    expect(worker).toEqual(server);
  });
});
