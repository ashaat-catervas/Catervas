import path from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig, type Plugin } from "vitest/config";

const here = path.dirname(fileURLToPath(import.meta.url));
const hosts = path.join(here, "..", "daemon", "test", "hosts") + path.sep;

/** The tests every host must pass, from the daemon, run each test inside an object of its own (test/in-object.ts). */
const eachTestInAnObject: Plugin = {
  name: "catervas-host-tests-in-an-object",
  enforce: "pre",
  resolveId(source, importer) {
    if (source === "vitest" && importer?.startsWith(hosts)) return path.join(here, "test", "in-object.ts");
    return null;
  },
};

export default defineConfig({
  plugins: [eachTestInAnObject, cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.test.jsonc" },
      // The account database's layout, which test/setup.ts applies before the tests.
      miniflare: { bindings: { TEST_MIGRATIONS: await readD1Migrations(path.join(here, "migrations")) } },
    })),
  ],
  resolve: {
    // The daemon's database piece for Node is never used here; the store is given the object's own database.
    alias: { "better-sqlite3": path.join(here, "test", "no-sqlite-file.ts") },
  },
  test: { include: ["test/**/*.test.ts"], setupFiles: ["./test/setup.ts"], testTimeout: 30_000 },
});
