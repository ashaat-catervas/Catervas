import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { builtinAdapters, downloadCommand } from "@catervas/adapters";
import { runInstall } from "../src/install.js";

describe("installing a harness from the dashboard", () => {
  it("reports success when the installer finishes well", async () => {
    const result = await runInstall("echo installing; echo done");
    expect(result).toEqual({ ok: true, output: "installing\ndone" });
  });

  it("reports failure with the end of what the installer said", async () => {
    const result = await runInstall("echo 'permission denied' >&2; exit 3");
    expect(result.ok).toBe(false);
    expect(result.output).toContain("permission denied");
  });

  it("gives an installer no way to stop and ask, so it fails instead of waiting", async () => {
    // `read` gets the end of its input at once, because the input is closed.
    const result = await runInstall("read answer || exit 7");
    expect(result.ok).toBe(false);
  });

  it("stops an installer that takes too long", async () => {
    const result = await runInstall("sleep 5", { timeoutMs: 200 });
    expect(result.ok).toBe(false);
    expect(result.output).toContain("took too long");
  });

  it("knows a fixed install command and its makers' page for every harness it offers", () => {
    for (const adapter of builtinAdapters) {
      expect(adapter.install, adapter.id).toBeDefined();
      expect(adapter.install!.docs.startsWith("https://"), adapter.id).toBe(true);
    }
  });

  it("downloads a program from its makers' archive for this computer, checked before it is unpacked", () => {
    const download = {
      binary: "tool",
      assets: {
        "linux-x64": { url: "https://example.com/tool-linux.tar.gz", sha256: "a".repeat(64) },
        "darwin-arm64": { url: "https://example.com/tool-mac.tar.gz", sha256: "b".repeat(64) },
      },
    };
    const linux = downloadCommand(download, "linux-x64")!;
    expect(linux).toContain("https://example.com/tool-linux.tar.gz");
    expect(linux).toContain(`${"a".repeat(64)}  download.tar.gz" | sha256sum -c -`);
    // The archive is checked before tar runs, and `set -e` stops at a wrong checksum.
    expect(linux.indexOf("sha256sum")).toBeLessThan(linux.indexOf("tar -xzf"));
    expect(linux.startsWith("set -e")).toBe(true);
    expect(downloadCommand(download, "darwin-arm64")).toContain("shasum -a 256 -c -");
    expect(downloadCommand(download, "win32-x64")).toBeNull();
  });

  it("refuses to unpack an archive whose checksum is wrong", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "catervas-download-"));
    fs.writeFileSync(path.join(dir, "tool"), "#!/bin/sh\necho hi\n", { mode: 0o755 });
    execFileSync("tar", ["-czf", path.join(dir, "tool.tar.gz"), "-C", dir, "tool"]);
    const home = path.join(dir, "home");
    // A file address stands in for the makers' site, so the test needs no network.
    const command = downloadCommand({ binary: "tool", assets: { here: { url: "https://example.com/x", sha256: "0".repeat(64) } } }, "here")!
      .replace(/curl -fsSL -o "\$tmp\/download.tar.gz" \S+/, `cp ${path.join(dir, "tool.tar.gz")} "$tmp/download.tar.gz"`);
    const result = await runInstall(command, { env: { ...process.env, HOME: home } });
    expect(result.ok).toBe(false);
    expect(fs.existsSync(path.join(home, ".local", "bin", "tool"))).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
