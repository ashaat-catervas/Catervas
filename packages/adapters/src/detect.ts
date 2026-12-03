import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { DetectedHarness, HostInfo } from "./types.js";

/** Folders where harnesses are commonly installed but which are not always on PATH. */
const EXTRA_DIRS = [
  ".local/bin",
  ".claude/local",
  ".npm-global/bin",
  ".bun/bin",
  ".cargo/bin",
  ".volta/bin",
];
const SYSTEM_DIRS = ["/opt/homebrew/bin", "/usr/local/bin"];
const VERSION_TIMEOUT_MS = 5_000;

function isExecutable(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** Find a program by name, the way a shell would, plus a few usual install folders. */
export function findBinary(names: string[], host: HostInfo): string | null {
  const dirs = [
    ...(host.env.PATH ?? "").split(path.delimiter).filter((dir) => dir !== ""),
    ...EXTRA_DIRS.map((dir) => path.join(host.home, dir)),
    ...SYSTEM_DIRS,
  ];
  for (const name of names) {
    for (const dir of dirs) {
      const candidate = path.join(dir, name);
      if (isExecutable(candidate)) return candidate;
    }
  }
  return null;
}

function readVersion(binary: string, args: string[], host: HostInfo): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      binary,
      args,
      { timeout: VERSION_TIMEOUT_MS, env: host.env },
      (error, stdout, stderr) => {
        if (error) return resolve(null);
        const match = /\d+\.\d+\.\d+[\w.-]*/.exec(`${stdout}\n${stderr}`);
        resolve(match ? match[0] : null);
      },
    );
  });
}

export async function detectBinary(
  names: string[],
  versionArgs: string[],
  host: HostInfo,
): Promise<DetectedHarness | null> {
  const found = findBinary(names, host);
  if (found === null) return null;
  return { path: found, version: await readVersion(found, versionArgs, host) };
}
