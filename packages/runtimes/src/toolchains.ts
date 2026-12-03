import fs from "node:fs";
import path from "node:path";

/**
 * A local agent gets its own HOME, so tools that keep their files under the
 * real home directory would look in the wrong place. For each toolchain found
 * on the machine, Catervas points the tool back at its real location. Users never
 * see or type these paths.
 */
export interface Toolchain {
  id: string;
  name: string;
  env: Record<string, string>;
}

interface ToolchainRule {
  id: string;
  name: string;
  /** Environment variable -> directory relative to the real home. */
  dirs: Record<string, string>;
}

const RULES: ToolchainRule[] = [
  { id: "rust", name: "Rust", dirs: { CARGO_HOME: ".cargo", RUSTUP_HOME: ".rustup" } },
  { id: "nvm", name: "Node (nvm)", dirs: { NVM_DIR: ".nvm" } },
  { id: "volta", name: "Node (Volta)", dirs: { VOLTA_HOME: ".volta" } },
  { id: "fnm", name: "Node (fnm)", dirs: { FNM_DIR: ".local/share/fnm" } },
  { id: "bun", name: "Bun", dirs: { BUN_INSTALL: ".bun" } },
  { id: "deno", name: "Deno", dirs: { DENO_INSTALL: ".deno" } },
  { id: "pyenv", name: "Python (pyenv)", dirs: { PYENV_ROOT: ".pyenv" } },
  { id: "rye", name: "Python (Rye)", dirs: { RYE_HOME: ".rye" } },
  { id: "go", name: "Go", dirs: { GOPATH: "go" } },
  { id: "rbenv", name: "Ruby (rbenv)", dirs: { RBENV_ROOT: ".rbenv" } },
  { id: "sdkman", name: "Java (SDKMAN)", dirs: { SDKMAN_DIR: ".sdkman" } },
  { id: "asdf", name: "asdf", dirs: { ASDF_DATA_DIR: ".asdf" } },
  { id: "mise", name: "mise", dirs: { MISE_DATA_DIR: ".local/share/mise" } },
];

function isDirectory(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Find the toolchains installed for the real user. A location the user has
 * already set through an environment variable wins over the default one.
 */
export function detectToolchains(realHome: string, hostEnv: NodeJS.ProcessEnv): Toolchain[] {
  const found: Toolchain[] = [];
  for (const rule of RULES) {
    const env: Record<string, string> = {};
    for (const [variable, relative] of Object.entries(rule.dirs)) {
      const location = hostEnv[variable] ?? path.join(realHome, relative);
      if (isDirectory(location)) env[variable] = location;
    }
    if (Object.keys(env).length > 0) found.push({ id: rule.id, name: rule.name, env });
  }
  return found;
}
