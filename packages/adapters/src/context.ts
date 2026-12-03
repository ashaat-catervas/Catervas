import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { AgentPaths, ConnectorConfig } from "@catervas/core";
import type { HostInfo } from "./types.js";

/**
 * Where a harness keeps what it has accumulated for the user: instructions,
 * settings, skills and connectors. Catervas uses this to offer "bring over your
 * existing setup" when an agent is created. An import is a one-time copy and
 * never a link: afterwards the agent's context is its own.
 *
 * Text values may use {{home}} (the real user's home folder) and {{profile}}
 * (the agent's own home folder).
 */
export const ContextRules = z.object({
  /** The folder holding the user's own setup of this harness. */
  source: z.string(),
  /** A variable that, when the user has set it, names that folder instead. */
  sourceEnv: z.string().optional(),
  /** The matching folder inside an agent's profile. */
  target: z.string(),
  /** Files and folders to copy, relative to the source, with what to call each. */
  copy: z.array(z.object({ path: z.string(), label: z.string() })).default([]),
  /** A JSON file listing the user's MCP servers, and the key they are under. */
  mcp: z.object({ file: z.string(), key: z.string() }).optional(),
});
export type ContextRules = z.infer<typeof ContextRules>;

export interface ImportedConnector {
  config: ConnectorConfig;
  /** Values that may be keys. They go to the vault, never into the agent's description. */
  secrets: Record<string, string>;
}

export interface ContextSummary {
  /** What was found, in words: "instructions", "3 skills", "2 connectors". */
  items: string[];
}

function sourceDir(rules: ContextRules, host: HostInfo): string {
  const override = rules.sourceEnv ? host.env[rules.sourceEnv] : undefined;
  return override ?? rules.source.replaceAll("{{home}}", host.home);
}

function connectorName(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  return (cleaned || "connector").slice(0, 40);
}

function strings(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

/** Read the user's MCP servers in the common `{ name: { command | url, ... } }` shape. */
function readConnectors(rules: ContextRules, host: HostInfo): ImportedConnector[] {
  if (!rules.mcp) return [];
  let servers: Record<string, any>;
  try {
    const file = rules.mcp.file.replaceAll("{{home}}", host.home);
    servers = JSON.parse(fs.readFileSync(file, "utf8"))[rules.mcp.key] ?? {};
  } catch {
    return [];
  }
  const found: ImportedConnector[] = [];
  const taken = new Set<string>();
  for (const [rawName, server] of Object.entries(servers)) {
    if (typeof server !== "object" || server === null) continue;
    const name = connectorName(rawName);
    if (taken.has(name)) continue;
    if (typeof server.url === "string") {
      // Any header might carry a key, so every one of them is treated as secret.
      const secrets = strings(server.headers);
      found.push({
        config: {
          kind: "http",
          name,
          url: server.url,
          headers: {},
          secrets: Object.keys(secrets),
          // A service set up with no key at all is one the user signs in to in the browser.
          signIn: Object.keys(secrets).length === 0,
        },
        secrets,
      });
    } else if (typeof server.command === "string") {
      const secrets = strings(server.env);
      found.push({
        config: {
          kind: "stdio",
          name,
          command: server.command,
          args: Array.isArray(server.args) ? server.args.map(String) : [],
          env: {},
          secrets: Object.keys(secrets),
        },
        secrets,
      });
    } else continue;
    taken.add(name);
  }
  return found;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** Say what the user's existing setup holds, without copying anything. */
export function inspectContext(rules: ContextRules, host: HostInfo): ContextSummary {
  const source = sourceDir(rules, host);
  const items: string[] = [];
  for (const entry of rules.copy) {
    const target = path.join(source, entry.path);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(target);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      const count = fs.readdirSync(target).filter((name) => !name.startsWith(".")).length;
      if (count > 0) items.push(plural(count, entry.label));
    } else items.push(entry.label);
  }
  const connectors = readConnectors(rules, host).length;
  if (connectors > 0) items.push(plural(connectors, "connector"));
  return { items };
}

/** Copy the user's existing setup into an agent's profile. Returns the connectors found. */
export function importContext(
  rules: ContextRules,
  host: HostInfo,
  paths: AgentPaths,
): ImportedConnector[] {
  const source = sourceDir(rules, host);
  const target = rules.target.replaceAll("{{profile}}", paths.home);
  fs.mkdirSync(target, { recursive: true });
  for (const entry of rules.copy) {
    const from = path.join(source, entry.path);
    if (!fs.existsSync(from)) continue;
    // Follow links, so the agent gets real files of its own and not pointers
    // back into the user's setup.
    fs.cpSync(from, path.join(target, entry.path), { recursive: true, dereference: true });
  }
  return readConnectors(rules, host);
}
