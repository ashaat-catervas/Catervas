import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { agentPaths, catervasHome, daemonPaths } from "@catervas/core";

/**
 * Catervas keeps everything in ~/.catervas. That folder may be a link to a folder kept elsewhere. Everything is
 * then recorded under the real folder's path, so that the paths each agent's
 * history and repositories were recorded under stay the same.
 */

let scratch: string;
const saved: Record<string, string | undefined> = {};
const NAMES = ["HOME", "CATERVAS_HOME"];

beforeEach(() => {
  scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "catervas-link-")));
  for (const name of NAMES) saved[name] = process.env[name];
  delete process.env.CATERVAS_HOME;
  process.env.HOME = scratch;
});

afterEach(() => {
  for (const name of NAMES) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
  fs.rmSync(scratch, { recursive: true, force: true });
});

describe("Catervas's folder", () => {
  it("is ~/.catervas, whether or not it exists yet", () => {
    expect(catervasHome()).toBe(path.join(scratch, ".catervas"));
  });
});

describe("a link in place of Catervas's folder", () => {
  it("is followed to the real folder, and every path is recorded under it", () => {
    const real = path.join(scratch, "elsewhere", "kept");
    fs.mkdirSync(real, { recursive: true });
    fs.symlinkSync(real, path.join(scratch, ".catervas"));
    expect(catervasHome()).toBe(real);
    expect(daemonPaths(catervasHome()).home).toBe(real);
    expect(agentPaths("ag_1", catervasHome()).workspace).toBe(path.join(real, "agents", "ag_1", "workspace"));
  });

  it("is followed when it is written relative to the home folder", () => {
    fs.mkdirSync(path.join(scratch, "kept"));
    fs.symlinkSync("kept", path.join(scratch, ".catervas"));
    expect(catervasHome()).toBe(path.join(scratch, "kept"));
  });

  it("that leads nowhere leaves ~/.catervas as the folder", () => {
    fs.symlinkSync(path.join(scratch, "missing"), path.join(scratch, ".catervas"));
    expect(catervasHome()).toBe(path.join(scratch, ".catervas"));
  });

  it("is not needed: a plain ~/.catervas folder is used as it is", () => {
    fs.mkdirSync(path.join(scratch, ".catervas"));
    expect(catervasHome()).toBe(path.join(scratch, ".catervas"));
  });

  it("gives way to CATERVAS_HOME, which is used exactly as given", () => {
    fs.mkdirSync(path.join(scratch, "kept"));
    fs.symlinkSync(path.join(scratch, "kept"), path.join(scratch, ".catervas"));
    process.env.CATERVAS_HOME = path.join(scratch, ".catervas");
    expect(catervasHome()).toBe(path.join(scratch, ".catervas"));
  });
});
