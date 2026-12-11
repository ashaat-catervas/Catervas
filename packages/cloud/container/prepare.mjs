// Put the runner's bundle and the ready-made skills beside the Dockerfile, so that the image can be built from this
// folder alone.
// Run `pnpm build` first. Usage: node packages/cloud/container/prepare.mjs
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const bundle = fileURLToPath(new URL("../../runner/dist/runner.bundle.cjs", import.meta.url));
if (!fs.existsSync(bundle)) {
  console.error("The runner's bundle is not built yet. Run pnpm build first.");
  process.exit(1);
}
fs.copyFileSync(bundle, `${here}/runner.cjs`);
console.log(`Copied the runner's bundle to ${here}runner.cjs`);
// The program that stands between the agent program and a connector's program, as on a person's own computer.
fs.copyFileSync(fileURLToPath(new URL("../../daemon/assets/connector-gate.mjs", import.meta.url)), `${here}/connector-gate.mjs`);
console.log(`Copied the connector gate to ${here}connector-gate.mjs`);
// Every ready-made skill, so that an agent in the cloud can be given any of them, as an ecosystem does.
const skills = fileURLToPath(new URL("../../daemon/assets/skill-catalog/skills", import.meta.url));
fs.rmSync(`${here}/skills`, { recursive: true, force: true });
fs.cpSync(skills, `${here}/skills`, { recursive: true });
console.log(`Copied ${fs.readdirSync(skills).length} ready-made skills to ${here}skills`);
