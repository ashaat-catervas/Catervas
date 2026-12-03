/** Stands in for `better-sqlite3`, which the cloud host never opens: an object's database is given to the store instead. */
export default class NoSqliteFile {
  constructor() {
    throw new Error("The cloud host keeps no SQLite file; the store is given an object's own database.");
  }
}
