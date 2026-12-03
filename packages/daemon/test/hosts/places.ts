import { afterEach } from "vitest";
import { Store } from "../../src/store.js";
import type { TestHost } from "./host.js";

/**
 * The places a test opened, closed and thrown away after each test. `open`
 * gives a store over a new place of the host, and `reopen` closes that store
 * and opens the same place again, as a restart would.
 */
export function places(host: TestHost) {
  const made: { place: ReturnType<TestHost["place"]>; stores: Store[] }[] = [];
  afterEach(() => {
    for (const { place, stores } of made.splice(0)) {
      for (const store of stores) {
        try {
          store.close();
        } catch {
          // Already closed by the test.
        }
      }
      place.dispose();
    }
  });
  return {
    open(): { store: Store; reopen: () => Store } {
      const place = host.place();
      const entry = { place, stores: [new Store(place.open())] };
      made.push(entry);
      return {
        store: entry.stores[0]!,
        reopen: () => {
          entry.stores.at(-1)!.close();
          const again = new Store(place.open());
          entry.stores.push(again);
          return again;
        },
      };
    },
  };
}
