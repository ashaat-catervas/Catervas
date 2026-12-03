import { describe, expect, it } from "vitest";
import { builtinAdapters } from "@catervas/adapters";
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
});
