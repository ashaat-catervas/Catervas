import { env, runInDurableObject } from "cloudflare:test";
import * as vitest from "vitest";

/**
 * Cloudflare lets an object's database be reached only from inside that object. The tests every host must pass
 * open their database in the middle of a test, so the cloud host runs each of those tests inside an object of
 * its own, new for that test, and gives the test that object's storage. The suites import this file in place of
 * `vitest` (see vitest.config.ts); everything else is vitest's own.
 */
export * from "vitest";

let current: DurableObjectStorage | null = null;
let made = 0;

/** The storage of the object the running test is inside. */
export function currentStorage(): DurableObjectStorage {
  if (!current) throw new Error("A host test asked for a database outside a test.");
  return current;
}

type Body = (...args: unknown[]) => unknown;

function insideObject(body: Body): Body {
  return async (...args: unknown[]) => {
    const stub = env.HOST_TEST.get(env.HOST_TEST.idFromName(`test-${++made}`));
    await runInDurableObject(stub, async (_instance, state) => {
      current = state.storage;
      try {
        await body(...args);
      } finally {
        current = null;
      }
    });
  };
}

export const it = ((name: string, ...rest: unknown[]) => {
  const at = rest.findIndex((each) => typeof each === "function");
  if (at >= 0) rest[at] = insideObject(rest[at] as Body);
  return (vitest.it as unknown as (...all: unknown[]) => unknown)(name, ...rest);
}) as typeof vitest.it;
export const test = it;
