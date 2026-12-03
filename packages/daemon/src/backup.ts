import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { DB_NAME, daemonPaths, dbFile } from "@catervas/core";
import { systemKeyStore } from "./keychain.js";

/**
 * A backup holds everything needed to bring Catervas back as it was: the record of
 * agents and conversations, the encrypted keys and sign-ins together with the
 * key that opens them, the shelf of connectors and skills, the skills of each group, the pictures each
 * workspace keeps, and each agent's own folder. Agents' project folders are left out: they can be large, and the code in them
 * belongs in its repository.
 *
 * Because it contains the key that opens the vault, a backup is as sensitive as
 * the Catervas folder itself and stays inside it. This holds even where the key is
 * kept in the operating system's keychain: the backup gets a copy of it in a
 * file, so that it can be put back on its own. After a restore, Catervas moves the
 * key into the keychain again at its next start.
 */
export interface BackupInfo {
  name: string;
  createdAt: number;
  bytes: number;
}

/** Top-level files and folders that are copied whole. */
const WHOLE = ["vault.enc", "vault.key", "config.json", "library", "manifests", "groups", "files"];
/** The parts of each agent's folder that are kept. */
const PER_AGENT = ["home", "skills"];

function backupsDir(home: string): string {
  return path.join(home, "backups");
}

function size(target: string): number {
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) return stat.size;
  return fs.readdirSync(target).reduce((sum, entry) => sum + size(path.join(target, entry)), 0);
}

function copy(from: string, to: string): void {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  // Links are copied as links, so a backup cannot pull in files from elsewhere.
  fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true });
}

export function listBackups(home: string): BackupInfo[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(backupsDir(home));
  } catch {
    return [];
  }
  return names
    .filter((name) => fs.existsSync(dbFile(path.join(backupsDir(home), name))))
    .map((name) => {
      const dir = path.join(backupsDir(home), name);
      return { name, createdAt: fs.statSync(dir).mtimeMs, bytes: size(dir) };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Write the vault's key into a backup when it is kept in the keychain and not
 * in Catervas's folder, so that the backup can be opened on its own, on any machine.
 */
function keepKey(home: string, dir: string, key: Buffer | undefined): void {
  if (!fs.existsSync(path.join(dir, "vault.enc")) || fs.existsSync(path.join(dir, "vault.key"))) return;
  const hex = key?.toString("hex") ?? systemKeyStore(home)?.read()?.trim();
  if (!hex) {
    throw new Error(
      "The backup could not be finished: the key that opens the saved keys and sign-ins could not be read from the keychain.",
    );
  }
  fs.writeFileSync(path.join(dir, "vault.key"), hex, { mode: 0o600 });
}

/**
 * Make a backup. Safe while Catervas is running. A running Catervas passes the vault's
 * key; without it the key is read from the keychain when it is kept there.
 */
export async function createBackup(home: string, key?: Buffer): Promise<BackupInfo> {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  let name = stamp;
  for (let count = 2; fs.existsSync(path.join(backupsDir(home), name)); count++) {
    name = `${stamp}-${count}`;
  }
  const dir = path.join(backupsDir(home), name);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

  // The database is copied through SQLite itself, which gives a consistent
  // copy even while it is being written to.
  const db = new Database(daemonPaths(home).db, { readonly: true });
  try {
    await db.backup(path.join(dir, DB_NAME));
  } finally {
    db.close();
  }
  for (const entry of WHOLE) copy(path.join(home, entry), path.join(dir, entry));
  try {
    keepKey(home, dir, key);
  } catch (error) {
    // A backup that cannot be opened is worse than none, because it looks like one.
    fs.rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  const agents = path.join(home, "agents");
  if (fs.existsSync(agents)) {
    for (const agentId of fs.readdirSync(agents)) {
      for (const part of PER_AGENT) {
        copy(path.join(agents, agentId, part), path.join(dir, "agents", agentId, part));
      }
    }
  }
  return { name, createdAt: Date.now(), bytes: size(dir) };
}

/**
 * Put a backup back. Catervas must be stopped, and so must its agents, because this
 * replaces files they have open. Workspaces are not touched.
 */
export function restoreBackup(home: string, name: string): void {
  const dir = path.join(backupsDir(home), path.basename(name));
  if (!fs.existsSync(dbFile(dir))) {
    throw new Error(`There is no backup named "${name}".`);
  }
  const paths = daemonPaths(home);
  for (const leftover of [paths.db, `${paths.db}-wal`, `${paths.db}-shm`]) {
    fs.rmSync(leftover, { force: true });
  }
  fs.copyFileSync(dbFile(dir), paths.db);
  for (const entry of WHOLE) {
    fs.rmSync(path.join(home, entry), { recursive: true, force: true });
    copy(path.join(dir, entry), path.join(home, entry));
  }
  const saved = path.join(dir, "agents");
  if (fs.existsSync(saved)) {
    for (const agentId of fs.readdirSync(saved)) {
      for (const part of PER_AGENT) {
        const target = path.join(home, "agents", agentId, part);
        fs.rmSync(target, { recursive: true, force: true });
        copy(path.join(saved, agentId, part), target);
      }
    }
  }
}
