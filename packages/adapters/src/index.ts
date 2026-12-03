import { builtinAdapters } from "./builtin.js";
import { fakeAdapter } from "./fake.js";
import type { HarnessAdapter } from "./types.js";

export * from "./types.js";
export * from "./acp.js";
export * from "./fake.js";
export * from "./detect.js";
export * from "./bridges.js";
export * from "./manifest.js";
export * from "./context.js";
export * from "./builtin.js";

const adapters = new Map<string, HarnessAdapter>(
  [fakeAdapter, ...builtinAdapters].map((adapter) => [adapter.id, adapter]),
);

export function registerAdapter(adapter: HarnessAdapter): void {
  adapters.set(adapter.id, adapter);
}

export function getAdapter(id: string): HarnessAdapter | undefined {
  return adapters.get(id);
}

export function listAdapters(): HarnessAdapter[] {
  return [...adapters.values()];
}
