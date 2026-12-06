import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openSqliteFile } from "../src/sql.js";
import { Store } from "../src/store.js";
import { tempHome } from "./helpers.js";

// Scaling step 5, 4 December 2026: the installed version prepared every statement afresh, and two questions about an
// agent's history walked all of it.
const homes: string[] = [];
afterEach(() => {
  for (const home of homes.splice(0)) fs.rmSync(home, { recursive: true, force: true });
});
const file = () => {
  const home = tempHome();
  homes.push(home);
  return path.join(home, "catervas.db");
};

describe("the database of an installed Catervas", () => {
  it("prepares each statement once and gives the same one again", () => {
    const db = openSqliteFile(file());
    db.exec("CREATE TABLE t (n INTEGER)");
    const first = db.prepare("INSERT INTO t VALUES (?)");
    expect(db.prepare("INSERT INTO t VALUES (?)")).toBe(first);
    first.run(1);
    db.prepare("INSERT INTO t VALUES (?)").run(2);
    expect(db.prepare("SELECT n FROM t ORDER BY n").all()).toEqual([{ n: 1 }, { n: 2 }]);
    db.close();
  });

  it("has the indexes that keep an agent's history quick to read, and uses them", () => {
    const at = file();
    new Store(at).close();
    const db = openSqliteFile(at);
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'events'").all() as { name: string }[]).map((row) => row.name);
    expect(names).toEqual(expect.arrayContaining(["events_type", "events_session_type"]));
    const plan = (sql: string) => (db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all("a", "s", 1, 1) as { detail: string }[]).map((row) => row.detail).join(" ");
    expect(plan("SELECT seq FROM events WHERE agent_id = ? AND session_id = ? AND seq < ? AND type = 'turn.start' ORDER BY seq DESC LIMIT ?")).toContain("events_session_type");
    db.close();
  });
});
