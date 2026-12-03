import { spawn } from "node:child_process";

/**
 * Installing a harness on this machine, when the person asks for it from the
 * dashboard. The command is never chosen by the dashboard: it is the fixed
 * command in the harness's own description, as its makers publish it. It runs
 * as the person who started Catervas, with no way to answer a question (its input
 * is closed), so an installer that stops to ask fails instead of hanging, and
 * it is stopped after a time limit.
 */

export interface InstallResult {
  ok: boolean;
  /** The end of what the command printed, for when it fails. */
  output: string;
}

const KEEP = 4000;

export function runInstall(command: string, options: { timeoutMs?: number; env?: NodeJS.ProcessEnv } = {}): Promise<InstallResult> {
  const timeoutMs = options.timeoutMs ?? 10 * 60_000;
  return new Promise((resolve) => {
    let output = "";
    const keep = (chunk: Buffer) => {
      output = (output + chunk.toString("utf8")).slice(-KEEP);
    };
    const child = spawn("sh", ["-c", command], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...(options.env ?? process.env), CI: "1", npm_config_yes: "true" },
    });
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => {
      output += "\nThe installer took too long and was stopped.";
      child.kill("SIGTERM");
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, output: `${output}\n${error.message}`.trim() });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, output: output.trim() });
    });
  });
}
