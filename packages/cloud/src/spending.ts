import { CatervasError } from "../../daemon/src/errors.js";
import type { Verdict } from "../../daemon/src/sockets.js";

/** What one model call used, in tokens, as the provider's answer says. */
export interface ModelUse {
  model: string;
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

/** The price of one model, in US dollars for a million tokens of each kind. */
export interface ModelPrice {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

/**
 * The prices of the models, by the model's name or the start of it, such as "claude-sonnet-4-5". The provider's
 * answers give tokens and never a price, so a deployment gives this table, and changes it without a release of
 * the product. This package names no price.
 */
export type PriceTable = Record<string, ModelPrice>;

const KINDS = ["input", "output", "cacheWrite", "cacheRead"] as const;

/**
 * The price of a model: the table's entry for its name, or for the longest start of its name the table has. A
 * model the table does not know is counted at the highest price of each kind in the table, so that a spending
 * limit is never too generous. Null when the table is empty.
 */
export function priceOf(table: PriceTable, model: string): ModelPrice | null {
  const names = Object.keys(table);
  if (names.length === 0) return null;
  const known = names.filter((name) => model === name || model.startsWith(name)).sort((a, b) => b.length - a.length)[0];
  if (known !== undefined) return table[known]!;
  const highest = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
  for (const price of Object.values(table)) for (const kind of KINDS) highest[kind] = Math.max(highest[kind], price[kind]);
  return highest;
}

/** What a call cost, in millionths of a US dollar: tokens times dollars for a million tokens. */
export function costOf(table: PriceTable, use: ModelUse): number {
  const price = priceOf(table, use.model);
  if (!price) return 0;
  return Math.round(KINDS.reduce((sum, kind) => sum + Math.max(0, use[kind]) * price[kind], 0));
}

/** A price table from a deployment's setting, written as JSON. Throws with plain words when it is not one. */
export function parsePriceTable(text: string | undefined): PriceTable {
  if (text === undefined || text.trim() === "") return {};
  const read = JSON.parse(text) as unknown;
  if (typeof read !== "object" || read === null || Array.isArray(read)) throw new Error("The price table must be an object of models.");
  const table: PriceTable = {};
  for (const [model, price] of Object.entries(read as Record<string, unknown>)) {
    const each = price as Record<string, unknown>;
    for (const kind of KINDS) {
      if (typeof each?.[kind] !== "number" || !Number.isFinite(each[kind]) || (each[kind] as number) < 0) {
        throw new Error(`The price table's entry for ${model} needs a number for ${kind}.`);
      }
    }
    table[model] = { input: each.input as number, output: each.output as number, cacheWrite: each.cacheWrite as number, cacheRead: each.cacheRead as number };
  }
  return table;
}

/** The month a time falls in, by the calendar in UTC, such as "2026-11". */
export function monthOf(at: number): string {
  return new Date(at).toISOString().slice(0, 7);
}

/** A workspace's spending this month, as its object keeps it. Money is in millionths of a US dollar. */
export interface SpendingState {
  month: string;
  /** The Owner's monthly limit, or null when none is set. */
  limit: number | null;
  used: number;
  calls: number;
  tokens: { input: number; output: number; cacheWrite: number; cacheRead: number };
  /** Whether the Owners were told this month that four fifths of the limit is used, and that all of it is. */
  warned: boolean;
  reached: boolean;
  setBy: string | null;
  setAt: number | null;
}

export function freshSpending(at: number, before?: SpendingState): SpendingState {
  return {
    month: monthOf(at),
    limit: before?.limit ?? null,
    used: 0,
    calls: 0,
    tokens: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 },
    warned: false,
    reached: false,
    setBy: before?.setBy ?? null,
    setAt: before?.setAt ?? null,
  };
}

/** The share of the limit at which the Owners are warned. */
export const WARN_SHARE = 0.8;

/** Dollars, written for a person, from millionths of a dollar: in cents, or to a hundredth of a cent where cents would hide the difference. */
export function dollars(micro: number): string {
  return micro % 10_000 === 0 ? `$${(micro / 1e6).toFixed(2)}` : `$${(micro / 1e6).toFixed(4)}`;
}

/** May another model call be made? Refused once the month's spending has reached the limit. */
export function mayCall(state: SpendingState): Verdict {
  if (state.limit === null || state.used < state.limit) return { allowed: true };
  return {
    allowed: false,
    reason: `This workspace has used its spending limit for the month (${dollars(state.used)} of ${dollars(state.limit)}), so Catervas refused the call to the model. An Owner can raise the limit on the workspace's settings; otherwise it starts again on the first day of next month.`,
  };
}

/** A limit from a person, in dollars, as millionths of a dollar; null takes the limit away. */
export function limitFrom(body: unknown): number | null {
  const value = (body as { limitUsd?: unknown } | undefined)?.limitUsd;
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1_000_000) {
    throw new CatervasError(400, "Give the monthly limit in US dollars, as a number from 0 to 1,000,000, or null for no limit.");
  }
  return Math.round(value * 1e6);
}
