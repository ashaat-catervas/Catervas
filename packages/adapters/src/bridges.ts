import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Some harnesses do not speak ACP themselves and need a small helper program
 * that does it for them. Catervas fetches the helper by itself the first time such a
 * harness is used and keeps it under its own folder. The helper is installed
 * without the copy of the harness it would normally bundle, because Catervas points
 * it at the copy already on the machine.
 */
export interface BridgeSpec {
  package: string;
  version: string;
}

const INSTALL_TIMEOUT_MS = 180_000;
const installing = new Map<string, Promise<string>>();

function entryPoint(dir: string, spec: BridgeSpec): string | null {
  const root = path.join(dir, "node_modules", ...spec.package.split("/"));
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as {
      bin?: string | Record<string, string>;
      main?: string;
    };
    const bin =
      typeof manifest.bin === "string"
        ? manifest.bin
        : (Object.values(manifest.bin ?? {})[0] ?? manifest.main);
    return bin ? path.join(root, bin) : null;
  } catch {
    return null;
  }
}

function install(dir: string, spec: BridgeSpec): Promise<void> {
  fs.mkdirSync(dir, { recursive: true });
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  return new Promise((resolve, reject) => {
    execFile(
      npm,
      [
        "install",
        "--prefix",
        dir,
        "--omit=optional",
        "--no-audit",
        "--no-fund",
        `${spec.package}@${spec.version}`,
      ],
      { timeout: INSTALL_TIMEOUT_MS },
      (error, _stdout, stderr) => {
        if (error) {
          reject(
            new Error(
              `Catervas could not fetch the helper it needs for this harness (${spec.package}). ` +
                `Check the internet connection and try again. ${stderr.trim().split("\n").pop() ?? ""}`,
            ),
          );
        } else resolve();
      },
    );
  });
}

/** Make sure the helper is installed and return the program to run. */
export function ensureBridge(catervasHome: string, spec: BridgeSpec): Promise<string> {
  const name = `${spec.package.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-/, "")}-${spec.version}`;
  const dir = path.join(catervasHome, "bridges", name);
  const existing = entryPoint(dir, spec);
  if (existing !== null && fs.existsSync(existing)) return Promise.resolve(existing);

  let pending = installing.get(dir);
  if (!pending) {
    pending = install(dir, spec)
      .then(() => {
        const entry = entryPoint(dir, spec);
        if (entry === null) throw new Error(`The helper ${spec.package} was fetched but is unusable.`);
        return entry;
      })
      .finally(() => installing.delete(dir));
    installing.set(dir, pending);
  }
  return pending;
}
