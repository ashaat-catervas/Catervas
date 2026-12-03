// Proves that the package made by pack.mjs works once installed: it installs
// the package into an empty folder the way a user would, starts Catervas from
// there, has an agent answer one message, and stops Catervas again.
// Run `pnpm build` first.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const freePort = () =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "catervas-package-"));
const prefix = path.join(scratch, "prefix");
const home = path.join(scratch, "home");
const port = await freePort();
// The trial copy keeps its vault key in a file, so it leaves nothing behind in the owner's keychain.
const env = { ...process.env, CATERVAS_HOME: home, CATERVAS_PORT: String(port), CATERVAS_KEYCHAIN: "off" };
// The commands run from the empty folder, so nothing can be found in the repository by accident.
const run = (command, args) =>
  execFileSync(command, args, { cwd: scratch, env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

let started = false;
try {
  const tarball = execFileSync("node", [path.join(root, "scripts", "pack.mjs")], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  })
    .trim()
    .split("\n")
    .pop();
  run("npm", ["install", "--global", "--prefix", prefix, "--no-audit", "--no-fund", tarball]);
  const catervas = path.join(prefix, "bin", "catervas");

  run(catervas, ["start"]);
  started = true;
  const { token } = JSON.parse(fs.readFileSync(path.join(home, "auth.json"), "utf8"));
  const call = async (method, route, body) => {
    const response = await fetch(`http://127.0.0.1:${port}${route}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body !== undefined && { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${route} answered ${response.status}: ${text}`);
    return text === "" ? undefined : JSON.parse(text);
  };

  const page = await fetch(`http://127.0.0.1:${port}/`);
  if (!page.ok || !(await page.text()).includes("<div id=\"root\">")) {
    throw new Error("The installed copy does not serve the dashboard.");
  }

  const agent = await call("POST", "/api/agents", {
    harness: { id: "fake" },
    name: "package check",
    start: true,
  });
  const session = await call("POST", `/api/agents/${agent.id}/sessions`);
  await call("POST", `/api/agents/${agent.id}/sessions/${session.id}/prompt`, { text: "hello" });
  let reply = "";
  for (let tries = 0; tries < 100 && !reply.includes("echo: hello"); tries++) {
    await sleep(100);
    const events = await call("GET", `/api/agents/${agent.id}/events?after=0&limit=100`);
    reply = events
      .filter((stored) => stored.event.type === "message.delta" && stored.event.role === "assistant")
      .map((stored) => stored.event.text)
      .join("");
  }
  if (!reply.includes("echo: hello")) throw new Error("The agent in the installed copy did not answer.");
  await call("DELETE", `/api/agents/${agent.id}`);
  console.log("The installed package starts, serves the dashboard and runs an agent.");
} finally {
  if (started) {
    try {
      run(path.join(prefix, "bin", "catervas"), ["stop"]);
    } catch {
      // Nothing more can be done here.
    }
  }
  fs.rmSync(scratch, { recursive: true, force: true });
}
