import type { SqlDatabase, SqlRunResult, SqlStatement, SqlValue } from "../../daemon/src/sql.js";

/**
 * The store's database over a Durable Object's own SQLite, through the same interface the Node host gives it
 * over a file. The statements are passed on unchanged. Five things are done differently, as the stage 0 trial
 * of the store on an object's SQLite found:
 *
 * 1. No `journal_mode` is set: the object's database keeps its own journal.
 * 2. The number of the last change to the layout is kept in the object's own small store of values, because
 *    `PRAGMA user_version` is refused. Those values live in a table of Cloudflare's own, which is never one of
 *    the store's.
 * 3. Several changes made as one go through `transactionSync`, because `BEGIN` and `SAVEPOINT` are refused. A
 *    transaction begun inside another becomes part of it, and only the inner part is undone when it throws.
 * 4. Stored bytes come back as an `ArrayBuffer` and are given back as a `Uint8Array`, as `better-sqlite3`
 *    gives a `Buffer`; a `bigint` is given to the database as a number.
 * 5. There is no `VACUUM INTO`. A copy of the database is not made by the store in the cloud; Cloudflare keeps
 *    thirty days of an object's database to go back to.
 *
 * Foreign keys are always checked in an object's database, as `openSqliteFile` asks for on Node.
 */
export function objectSql(storage: DurableObjectStorage): SqlDatabase {
  return {
    prepare: (sql) => new ObjectStatement(storage, sql),
    exec: (sql) => {
      storage.sql.exec(sql).toArray();
    },
    transaction: (work) => storage.transactionSync(work),
    layoutVersion: () => {
      const version = storage.kv.get<number>(LAYOUT_KEY);
      return typeof version === "number" ? version : 0;
    },
    setLayoutVersion: (version) => {
      if (!Number.isInteger(version) || version < 0) throw new Error(`A layout version is a whole number, not ${version}.`);
      storage.kv.put(LAYOUT_KEY, version);
    },
    // An object's database is open for as long as the object is; there is nothing to close.
    close: () => undefined,
  };
}

/** Where the number of the last change to the layout is kept, among the object's values. */
const LAYOUT_KEY = "catervas.layout-version";

class ObjectStatement implements SqlStatement {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly sql: string,
  ) {}

  run(...values: SqlValue[]): SqlRunResult {
    this.storage.sql.exec(this.sql, ...given(values)).toArray();
    // The cursor's count of rows written includes the indexes, so the database's own count is asked instead.
    const row = this.storage.sql.exec("SELECT changes() AS changes, last_insert_rowid() AS id").one();
    return { changes: Number(row.changes), lastInsertRowid: Number(row.id) };
  }

  get(...values: SqlValue[]): unknown {
    const rows = this.storage.sql.exec(this.sql, ...given(values)).toArray();
    return rows.length === 0 ? undefined : taken(rows[0]!);
  }

  all(...values: SqlValue[]): unknown[] {
    return this.storage.sql.exec(this.sql, ...given(values)).toArray().map(taken);
  }
}

/** Values as the object's database takes them. */
function given(values: SqlValue[]): SqlStorageValue[] {
  return values.map((value) => {
    if (value instanceof Uint8Array) return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer;
    if (typeof value === "bigint") return Number(value);
    if (value === undefined) return null;
    return value;
  });
}

/** A row as the store reads it, with stored bytes as a Buffer, as on Node. */
function taken(row: Record<string, SqlStorageValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(row)) out[name] = value instanceof ArrayBuffer ? Buffer.from(value) : value;
  return out;
}
