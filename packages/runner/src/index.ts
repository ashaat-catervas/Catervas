import { fileURLToPath } from "node:url";

/** The runner program, to be started with `node <runnerEntryPath> --launch <file>`. */
export const runnerEntryPath = fileURLToPath(new URL("./main.js", import.meta.url));

/**
 * The same program as one self-contained file, with everything it needs inside
 * it. This is what is handed to a container, which has none of Catervas's own files.
 */
export const runnerBundlePath = fileURLToPath(new URL("./runner.bundle.cjs", import.meta.url));
