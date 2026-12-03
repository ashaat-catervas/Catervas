import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterAll, describe, expect, it } from "vitest";
import { GroupSpec } from "@catervas/core";
import { startDaemon, type Daemon } from "../src/index.js";
import { StandInPeople, STAND_IN_HEADER } from "../src/sockets.js";
import { PEOPLE_STEP, Store } from "../src/store.js";
import { Client, tempHome } from "./helpers.js";

const homes: string[] = [];
const daemons: Daemon[] = [];
afterAll(async () => {
  for (const daemon of daemons) await daemon.close();
  for (const home of homes) fs.rmSync(home, { recursive: true, force: true });
});
const home = () => {
  const made = tempHome();
  homes.push(made);
  return made;
};

const group = (id: string, name: string) =>
  GroupSpec.parse({ id, ownerId: "owner", name, connectors: [], skills: [], github: null });

describe("people, memberships and invitations", () => {
  it("make today's owner a person and the Owner of every workspace in a home made by the old build", () => {
    const file = path.join(home(), "catervas.db");
    // A database as the build before people left it: no people tables, and two workspaces.
    new Store(file).close();
    const db = new Database(file);
    const version = db.pragma("user_version", { simple: true }) as number;
    // Every step after the one that made the people tables makes tables only if they are missing, so they may stay.
    db.exec(`DROP TABLE invitations; DROP TABLE memberships; DROP TABLE people;`);
    expect(PEOPLE_STEP).toBeGreaterThan(0);
    expect(version).toBeGreaterThan(PEOPLE_STEP);
    db.pragma(`user_version = ${PEOPLE_STEP}`);
    const insert = db.prepare(`INSERT INTO groups (id, owner_id, name, spec, created_at) VALUES (?, ?, ?, ?, ?)`);
    insert.run("grp_a", "owner", "Alpha", JSON.stringify(group("grp_a", "Alpha")), 10);
    // Early builds wrote the one owner as "local".
    insert.run("grp_b", "local", "Beta", JSON.stringify({ ...group("grp_b", "Beta"), ownerId: "local" }), 20);
    db.close();

    const store = new Store(file);
    expect(store.account.person("owner")).toMatchObject({ id: "owner", email: null, name: null });
    expect(store.account.members("grp_a")).toEqual([
      { personId: "owner", email: null, name: "Owner", role: "owner", since: 10, lastSeenAt: null, invitedBy: null },
    ]);
    expect(store.account.workspacesOf("owner")).toEqual(
      expect.arrayContaining([
        { groupId: "grp_a", role: "owner" },
        { groupId: "grp_b", role: "owner" },
      ]),
    );
    expect(store.account.person("local")).toBeUndefined();
    // A workspace made later by an owner written the early way is the one owner's too.
    store.account.saveGroup({ ...group("grp_c", "Gamma"), ownerId: "local" });
    expect(store.account.roleIn("grp_c", "owner")).toBe("owner");
    // The workspaces themselves are as they were.
    expect(store.account.listGroups().map((each) => each.spec.name)).toEqual(["Alpha", "Beta", "Gamma"]);
    store.close();
  });

  it("make whoever makes a workspace its first Owner, and forget the members with the workspace", () => {
    const store = new Store(path.join(home(), "catervas.db"));
    store.account.saveGroup(group("grp_new", "New"));
    expect(store.account.roleIn("grp_new", "owner")).toBe("owner");
    // Saving it again, changed, adds nobody.
    store.account.saveGroup({ ...group("grp_new", "Renamed") });
    expect(store.account.members("grp_new")).toHaveLength(1);
    store.account.deleteGroup("grp_new");
    expect(store.account.workspacesOf("owner")).toEqual([]);
    store.close();
  });

  it("turn an invitation into a membership when its person first signs in", () => {
    const store = new Store(path.join(home(), "catervas.db"));
    store.account.saveGroup(group("grp_1", "Launch team"));
    const asked = store.account.invite("grp_1", " Omar@Example.com ", "member", "owner", 100);
    expect(asked).toMatchObject({ invitation: { email: "omar@example.com", role: "member", invitedBy: "owner" } });
    expect(store.account.roleIn("grp_1", "omar")).toBeUndefined();
    // Asking again changes the role and makes no second invitation.
    store.account.invite("grp_1", "omar@example.com", "owner", "owner", 110);
    expect(store.account.invitations("grp_1")).toMatchObject([{ email: "omar@example.com", role: "owner" }]);

    const later = Date.now() + 1000;
    store.account.arrive({ id: "omar", email: "OMAR@example.com", name: "Omar" }, later);
    expect(store.account.roleIn("grp_1", "omar")).toBe("owner");
    expect(store.account.invitations("grp_1")).toEqual([]);
    // Who asked them is kept on the membership; whoever made the workspace was asked by nobody.
    expect(store.account.members("grp_1").map((each) => [each.name, each.role, each.lastSeenAt, each.invitedBy])).toEqual([
      ["Owner", "owner", null, null],
      ["Omar", "owner", later, "owner"],
    ]);
    // A known person joins at once, and is not asked twice.
    store.account.saveGroup(group("grp_2", "Second"));
    expect(store.account.invite("grp_2", "omar@example.com", "member", "owner")).toEqual({ joined: "omar" });
    expect(store.account.members("grp_2").find((each) => each.personId === "omar")?.invitedBy).toBe("owner");
    expect(() => store.account.invite("grp_2", "omar@example.com", "member", "owner")).toThrow(/already in this workspace/);
    expect(() => store.account.invite("grp_2", "not an address", "member", "owner")).toThrow(/not an email address/);
    store.close();
  });

  it("never leave a workspace without an Owner", () => {
    const store = new Store(path.join(home(), "catervas.db"));
    store.account.saveGroup(group("grp_1", "Launch team"));
    store.account.arrive({ id: "omar", email: "omar@example.com", name: "Omar" });
    store.account.invite("grp_1", "omar@example.com", "member", "owner");
    expect(() => store.account.setRole("grp_1", "owner", "member")).toThrow(/last Owner/);
    expect(() => store.account.removeMember("grp_1", "owner")).toThrow(/last Owner/);
    // With a second Owner, the first may step down, and then the second is the last.
    store.account.setRole("grp_1", "omar", "owner");
    store.account.setRole("grp_1", "owner", "member");
    expect(() => store.account.removeMember("grp_1", "omar")).toThrow(/last Owner/);
    store.account.removeMember("grp_1", "owner");
    expect(store.account.members("grp_1").map((each) => each.personId)).toEqual(["omar"]);
    expect(() => store.account.removeMember("grp_1", "owner")).toThrow(/not in this workspace/);
    store.close();
  });
});

describe("a Catervas on one person's own machine", () => {
  it("says that only one person signs in to it", async () => {
    const daemon = await startDaemon({ home: home(), port: 0, keyStore: null });
    daemons.push(daemon);
    expect(await new Client(daemon).call("GET", "/api/me")).toMatchObject({ personId: "owner", ownsThisCatervas: true, severalPeople: false });
  });
});

describe("the stand-in identity piece", () => {
  it("lets a test say that a call is from Ada, and keeps the owner's secret working", async () => {
    const daemon = await startDaemon({
      home: home(),
      port: 0,
      keyStore: null,
      sockets: { identity: new StandInPeople({ ada: { email: "ada@example.com", name: "Ada" } }) },
    });
    daemons.push(daemon);
    const owner = new Client(daemon);
    expect(await owner.call("GET", "/api/agents")).toEqual([]);
    expect(await owner.as("ada").call("GET", "/api/health")).toEqual({ ok: true });
    await owner.as("ada").call("GET", "/api/agents");
    // Someone the stand-in does not know is not signed in.
    const stranger = await fetch(`${daemon.url}/api/agents`, { headers: { [STAND_IN_HEADER]: "mallory" } });
    expect(stranger.status).toBe(401);
    // Ada's first call made her a person Catervas knows.
    expect(daemon.manager.people.person("ada")).toMatchObject({ email: "ada@example.com", name: "Ada" });
  });
});
