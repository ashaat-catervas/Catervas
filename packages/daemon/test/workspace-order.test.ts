import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { GroupView } from "../src/index.js";
import { Store } from "../src/store.js";
import { Client, boot, sleep, tempHome } from "./helpers.js";

let home: string;
let client: Client;

beforeAll(async () => {
  home = tempHome();
  client = await boot(home);
});

afterAll(async () => {
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

const names = (groups: GroupView[]) => groups.map((group) => group.name);
const listed = () => client.call<GroupView[]>("GET", "/api/groups");

async function refusal(promise: Promise<unknown>): Promise<number> {
  try {
    await promise;
  } catch (error) {
    return (error as { status: number }).status;
  }
  throw new Error("The request was expected to be refused.");
}

describe("the order of workspaces", () => {
  it("lists them oldest first until they are moved, then in the order they were put", async () => {
    for (const name of ["Alpha", "Beta", "Gamma"]) await client.call("POST", "/api/groups", { name });
    const before = await listed();
    expect(names(before)).toEqual(["Alpha", "Beta", "Gamma"]);

    // Gamma dragged onto the top of the list.
    const [alpha, beta, gamma] = before.map((group) => group.id);
    const moved = await client.call<GroupView[]>("PUT", "/api/groups/order", { ids: [gamma, alpha, beta] });
    expect(names(moved)).toEqual(["Gamma", "Alpha", "Beta"]);
    expect(names(await listed())).toEqual(["Gamma", "Alpha", "Beta"]);

    // A workspace made afterwards goes at the bottom.
    await client.call("POST", "/api/groups", { name: "Delta" });
    expect(names(await listed())).toEqual(["Gamma", "Alpha", "Beta", "Delta"]);
  });

  it("refuses an order that leaves a workspace out, names one twice or names one that does not exist", async () => {
    const ids = (await listed()).map((group) => group.id);
    expect(await refusal(client.call("PUT", "/api/groups/order", { ids: ids.slice(1) }))).toBe(409);
    expect(await refusal(client.call("PUT", "/api/groups/order", { ids: [ids[0], ...ids.slice(0, -1)] }))).toBe(409);
    expect(await refusal(client.call("PUT", "/api/groups/order", { ids: [...ids.slice(1), "grp_gone"] }))).toBe(409);
    expect(await refusal(client.call("PUT", "/api/groups/order", { ids: "not a list" }))).toBe(400);
    // Nothing was changed by the refused orders.
    expect((await listed()).map((group) => group.id)).toEqual(ids);
  });

  it("tells every open dashboard the new order", async () => {
    const ids = (await listed()).map((group) => group.id);
    const received: { type: string; groups?: GroupView[] }[] = [];
    const socket = new WebSocket(`ws://127.0.0.1:${client.daemon.port}/api/stream`, {
      headers: { authorization: `Bearer ${client.daemon.token}` },
    });
    socket.on("message", (data) => received.push(JSON.parse(data.toString())));
    await new Promise((resolve) => socket.once("open", resolve));
    const reversed = [...ids].reverse();
    await client.call("PUT", "/api/groups/order", { ids: reversed });
    await sleep(200);
    socket.close();
    const last = received.filter((message) => message.type === "groups").at(-1);
    expect(last?.groups?.map((group) => group.id)).toEqual(reversed);
  });

  it("keeps the order when Catervas starts again", async () => {
    const restartHome = tempHome();
    let daemon = await boot(restartHome);
    try {
      for (const name of ["One", "Two", "Three"]) await daemon.call("POST", "/api/groups", { name });
      const [one, two, three] = (await daemon.call<GroupView[]>("GET", "/api/groups")).map((group) => group.id);
      await daemon.call("PUT", "/api/groups/order", { ids: [two, three, one] });
      await daemon.daemon.close();
      daemon = await boot(restartHome);
      expect(names(await daemon.call<GroupView[]>("GET", "/api/groups"))).toEqual(["Two", "Three", "One"]);
    } finally {
      await daemon.daemon.close();
      fs.rmSync(restartHome, { recursive: true, force: true });
    }
  });

  it("gives workspaces from before this change the order they had, oldest first", () => {
    const dir = tempHome();
    const file = path.join(dir, "catervas.db");
    try {
      new Store(file).close();
      const db = new Database(file);
      // Undo the step that added the position and the ones after it, as on a database from before them.
      db.exec(`ALTER TABLE groups DROP COLUMN position`);
      db.exec(`ALTER TABLE agents DROP COLUMN seq_floor`);
      db.exec(`ALTER TABLE sessions DROP COLUMN remote`);
      db.exec(`DROP TABLE workspace_files`);
      const insert = db.prepare(`INSERT INTO groups (id, owner_id, name, spec, created_at) VALUES (?, 'owner', ?, ?, ?)`);
      for (const [id, name, at] of [["grp_b", "Second", 2000], ["grp_a", "First", 1000], ["grp_c", "Third", 3000]] as const) {
        insert.run(id, name, JSON.stringify({ id, ownerId: "owner", name, connectors: [], skills: [], github: null }), at);
      }
      // Back to before step 14, the position: that step, the four after it listed above, and those since, for design
      // conversations, for running jobs, for teams, for the board of cards, for the card each team message belongs
      // to, for pages stored as blocks, for pages inside pages, for the order of top-level pages, for links between
      // pages, for the Deleted list and what the owner has seen and for jobs kept on their own, which only make
      // tables that are left alone when they are there or change rows already changed, and those that came later.
      db.pragma(`user_version = 13`);
      db.close();

      const store = new Store(file);
      expect(store.listGroups().map((group) => group.spec.name)).toEqual(["First", "Second", "Third"]);
      store.close();
      const after = new Database(file);
      expect(after.prepare(`SELECT id, position FROM groups ORDER BY id`).all()).toEqual([
        { id: "grp_a", position: 0 },
        { id: "grp_b", position: 1 },
        { id: "grp_c", position: 2 },
      ]);
      after.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
