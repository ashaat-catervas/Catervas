import Database from "better-sqlite3";

/**
 * The database the store keeps its rows in, as the few things the store asks of it: run a statement, read
 * rows, and do several changes as one. Everything here is synchronous, so that the store's methods keep their
 * shape whichever database is behind it.
 *
 * On a person's own machine it is a SQLite file opened with `better-sqlite3` ({@link openSqliteFile}). The
 * cloud host of the hosting plan gives the store a Durable Object's own SQLite through the same interface.
 * Nothing outside this file names `better-sqlite3` for the store's sake.
 */
export interface SqlDatabase {
  /** Ready a statement to be run, once or many times. */
  prepare(sql: string): SqlStatement;
  /** Run one or more statements that take no values and give back no rows, such as a change to the layout. */
  exec(sql: string): void;
  /**
   * Do `work` as one change: all of it, or, when it throws, none of it. A transaction begun inside another
   * becomes part of it, and only the part inside is undone when that part throws and the error is caught.
   */
  transaction<T>(work: () => T): T;
  /** The number of the last change to the database's layout that this database has had, 0 when none. */
  layoutVersion(): number;
  /** Record that the database has had the change to its layout numbered `version`. */
  setLayoutVersion(version: number): void;
  close(): void;
}

/** A value a statement can be given, or give back in a row. */
export type SqlValue = string | number | bigint | Uint8Array | null;

export interface SqlRunResult {
  /** How many rows the statement inserted, changed or deleted. */
  changes: number;
  /** The row id of the last row inserted. */
  lastInsertRowid: number | bigint;
}

export interface SqlStatement {
  /** Run it for what it changes. */
  run(...values: SqlValue[]): SqlRunResult;
  /** Its first row, or `undefined` when there is none. */
  get(...values: SqlValue[]): unknown;
  /** All its rows. */
  all(...values: SqlValue[]): unknown[];
}

/** How many prepared statements a database keeps for use again. */
const STATEMENTS = 2000;

/** A SQLite file on this machine, with its journal kept beside it and foreign keys checked. */
export function openSqliteFile(file: string): SqlDatabase {
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  // Each statement is prepared once and kept (scaling step 5, 4 December 2026). Preparing one parses and plans its
  // SQL, and the same few hundred statements run for every event sent to every open dashboard. A statement is shared
  // safely, because this interface only runs it at once (run, get, all) and never changes how it answers. The
  // oldest is let go past STATEMENTS, for SQL built with a varying number of values.
  const kept = new Map<string, Database.Statement>();
  const prepare = (sql: string): Database.Statement => {
    const found = kept.get(sql);
    if (found) return found;
    const made = db.prepare(sql);
    if (kept.size >= STATEMENTS) kept.delete(kept.keys().next().value!);
    kept.set(sql, made);
    return made;
  };
  return {
    prepare,
    exec: (sql) => {
      db.exec(sql);
    },
    transaction: (work) => db.transaction(work)(),
    layoutVersion: () => db.pragma("user_version", { simple: true }) as number,
    setLayoutVersion: (version) => {
      if (!Number.isInteger(version) || version < 0) throw new Error(`A layout version is a whole number, not ${version}.`);
      db.pragma(`user_version = ${version}`);
    },
    close: () => {
      db.close();
    },
  };
}
