import { previousWake } from "@catervas/core";
import { z } from "zod";
import { CatervasError } from "./errors.js";
import type { Kanban } from "./kanban.js";
import type { ConnectorSignIn } from "./oauth.js";
import type { Store } from "./store.js";

/*
 * Visibility: how Google finds a workspace's site (owner, 5 December 2026; the plan is the page "Search and AI
 * visibility app: specification"). This is its first part, which reads Google Search Console and nothing else.
 *
 * In order: a person of the workspace connects Google Search Console. The sign-in belongs to the workspace, not to an
 * agent, and is made with Catervas's own Google app through the sign-in relay, or with the person's own Google app
 * (oauth.ts decides which). It asks Google only for reading Search Console. The person then chooses which of the
 * Google account's sites belong to the workspace. For each chosen site Catervas reads up to 16 months of daily totals
 * and the top searches and pages of the last 13 weeks, and keeps them in the workspace's own tables, so that the
 * report needs no call to Google. Once a day, at the workspace's refresh time, it reads the last days and weeks again,
 * because Google changes its newest numbers for a few days. When the first report is ready, the person who connected
 * gets a card on Waiting on you, which goes once someone reads the report.
 *
 * Nothing here writes to Google. Disconnecting asks Google to end the sign-in and deletes every number kept.
 */

/** The one permission Visibility asks Google for: reading Search Console. */
export const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
/** Google's address for the Search Console service. */
export const SEARCH_CONSOLE_URL = "https://www.googleapis.com/webmasters/v3";
/** The name a workspace's Search Console sign-in is kept under, beside the workspace's connectors. */
export const VISIBILITY_SIGN_IN = "visibility-search-console";

/** How many months of daily totals a site's first import reads: the most Google keeps. */
const MONTHS_KEPT = 16;
/** How many weeks of top searches and pages a site's first import reads, and how many a daily refresh reads again. */
const WEEKS_FIRST = 13;
const WEEKS_AGAIN = 2;
/** How many days of totals a daily refresh reads again, because Google changes its newest numbers for a few days. */
const DAYS_AGAIN = 10;
const TOP_QUERIES = 1000;
const TOP_PAGES = 500;
const MAX_SITES = 10;
const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const TIMEOUT_MS = 30_000;

export interface SearchRow {
  clicks: number;
  impressions: number;
  /** The average position in Google's results, 1 for the first. */
  position: number;
}

export interface VisibilityBrand {
  name: string;
  otherNames: string[];
  competitors: string[];
  /** Words that look like the brand but mean something else, so that an answer using them is not counted. */
  exclude: string[];
}

export interface VisibilityRecord {
  groupId: string;
  brand: VisibilityBrand;
  refreshTime: string;
  connectedBy: string | null;
  createdAt: number;
  lastAttemptAt: number | null;
  lastSuccessAt: number | null;
  lastError: string | null;
  readyCard: string | null;
}

export interface VisibilitySite {
  siteUrl: string;
  /** Google's word for what the account may do with the site, such as siteOwner. */
  permission: string;
  addedAt: number;
  /** When its first import finished; null until then. */
  importedAt: number | null;
}

/** A site the Google account can see, as offered to choose from. */
export interface GoogleSite {
  siteUrl: string;
  /** The site's address in plain words, such as harbourbakery.com. */
  label: string;
  /** A whole domain, or the pages under one address. */
  kind: "domain" | "prefix";
  permission: string;
  chosen: boolean;
}

/** What the dashboard is told about a workspace's Visibility. */
export interface VisibilityView {
  google: {
    connected: boolean;
    /** True when Google ended the sign-in by itself, so that the person must connect again. */
    lapsed: boolean;
    /** How a new sign-in would be made: the person's own Google app, Catervas's app through catervas.com, or not yet. */
    way: "own" | "relay" | "none";
  };
  sites: (VisibilitySite & { label: string; kind: "domain" | "prefix"; lastDay: string | null })[];
  /** The brand as the person saved it; null until they do. */
  brand: VisibilityBrand | null;
  /** What the brand step offers before the person saves it, from the first site's address. */
  brandSuggestion: VisibilityBrand;
  refresh: { running: boolean; time: string; lastSuccessAt: number | null; lastAttemptAt: number | null; lastError: string | null };
}

export interface ReportRow extends SearchRow {
  key: string;
  /** The click rate: clicks divided by impressions, 0 to 1. */
  ctr: number;
  /** The clicks of the same number of weeks before, to show the change. */
  clicksBefore: number;
}

export interface VisibilityReport {
  siteUrl: string;
  /** The newest day Google has numbers for; null before the first import. */
  lastDay: string | null;
  /** The last 7 days with numbers, and the 7 before them. */
  week: (SearchRow & { ctr: number }) | null;
  weekBefore: (SearchRow & { ctr: number }) | null;
  days: (SearchRow & { day: string })[];
  queries: ReportRow[];
  pages: ReportRow[];
  /** Searches whose average position is 8 to 20: the closest to Google's first page, most shown first. */
  nearFirstPage: ReportRow[];
}

const listOf = (what: string) =>
  z
    .array(z.string().trim().min(1).max(80, `Each ${what} has at most 80 characters.`))
    .max(20, `Give at most 20 ${what}s.`)
    .default([]);

export const BrandInput = z.object({
  name: z.string().trim().min(1, "Give the brand's name.").max(80),
  otherNames: listOf("other name"),
  competitors: listOf("competitor"),
  exclude: listOf("word to exclude"),
});

export const SitesInput = z.object({ sites: z.array(z.string().min(1).max(300)).max(MAX_SITES, `Choose at most ${MAX_SITES} sites.`) });

export const VisibilitySettingsInput = z.object({
  refreshTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "A time is written as hours and minutes, such as 06:00."),
});

export const ReportRange = z.enum(["28d", "3m", "16m"]).default("28d");

/** A site's address in plain words: "sc-domain:example.com" is the whole domain example.com. */
export function siteLabel(siteUrl: string): { label: string; kind: "domain" | "prefix" } {
  if (siteUrl.startsWith("sc-domain:")) return { label: siteUrl.slice("sc-domain:".length), kind: "domain" };
  return { label: siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, ""), kind: "prefix" };
}

/** A day as Google writes it, year-month-day, in UTC. */
export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const addDays = (day: string, days: number) => dayOf(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS);
/** The Monday of the week a day is in. */
export function weekOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

const withRate = (row: SearchRow) => ({ ...row, ctr: row.impressions > 0 ? row.clicks / row.impressions : 0 });

function total(days: SearchRow[]): (SearchRow & { ctr: number }) | null {
  if (days.length === 0) return null;
  const clicks = days.reduce((sum, day) => sum + day.clicks, 0);
  const impressions = days.reduce((sum, day) => sum + day.impressions, 0);
  const position = impressions > 0 ? days.reduce((sum, day) => sum + day.position * day.impressions, 0) / impressions : days.reduce((sum, day) => sum + day.position, 0) / days.length;
  return withRate({ clicks, impressions, position });
}

/** What Google's answer says went wrong, in plain words. */
function googleSaid(status: number, body: unknown): string {
  const message = (body as { error?: { message?: unknown } } | null)?.error?.message;
  if (status === 403) return "Google refused: this Google account may not read that site in Search Console.";
  if (status === 429) return "Google asked Catervas to wait, because of too many requests. Catervas tries again later.";
  return `Google answered ${status}${typeof message === "string" ? `: ${message.slice(0, 200)}` : "."}`;
}

export class Visibility {
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly going = new Set<string>();

  constructor(
    private readonly store: Store,
    private readonly signIn: Pick<ConnectorSignIn, "begin" | "isSignedIn" | "hasLapsed" | "accessToken" | "signOut" | "route">,
    private readonly kanban: Pick<Kanban, "addCard" | "removeCard">,
    /** Google's Search Console service; a stand-in in the tests. */
    private readonly serviceUrl: string = SEARCH_CONSOLE_URL,
    private readonly now: () => number = Date.now,
    private readonly fetcher: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  start(everyMs = 60_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), everyMs);
    this.timer.unref?.();
  }

  close(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async view(groupId: string): Promise<VisibilityView> {
    const record = this.store.getVisibility(groupId);
    const sites = this.store.visibilitySites(groupId).map((site) => ({ ...site, ...siteLabel(site.siteUrl), lastDay: this.store.lastVisibilityDay(groupId, site.siteUrl) }));
    const first = sites[0] ? sites[0].label : "";
    const word = first.split(".")[0] ?? "";
    return {
      google: {
        connected: this.signIn.isSignedIn(groupId, VISIBILITY_SIGN_IN),
        lapsed: this.signIn.hasLapsed(groupId, VISIBILITY_SIGN_IN),
        way: await this.signIn.route("google"),
      },
      sites,
      brand: record && record.brand.name !== "" ? record.brand : null,
      brandSuggestion: { name: word ? word[0]!.toUpperCase() + word.slice(1) : "", otherNames: first ? [first] : [], competitors: [], exclude: [] },
      refresh: {
        running: this.going.has(groupId),
        time: record?.refreshTime ?? "06:00",
        lastSuccessAt: record?.lastSuccessAt ?? null,
        lastAttemptAt: record?.lastAttemptAt ?? null,
        lastError: record?.lastError ?? null,
      },
    };
  }

  /** Start connecting Search Console for a workspace. Answers Google's page, or the relay's, to open in the browser. */
  async connect(groupId: string, personId: string | null): Promise<string> {
    const url = await this.signIn.begin(groupId, VISIBILITY_SIGN_IN, { url: this.serviceUrl, google: { scopes: [SEARCH_CONSOLE_SCOPE] } });
    this.store.saveVisibility(groupId, { connectedBy: personId }, this.now());
    return url;
  }

  /** The browser came back from Google: read the chosen sites again, if any were kept from an earlier sign-in. */
  connected(groupId: string): void {
    this.store.saveVisibility(groupId, {}, this.now());
    if (this.store.visibilitySites(groupId).length > 0) void this.refresh(groupId).catch(() => undefined);
  }

  /** Disconnect: Google is asked to end the sign-in, and every number kept for the workspace is deleted. */
  async disconnect(groupId: string): Promise<VisibilityView> {
    const record = this.store.getVisibility(groupId);
    if (record?.readyCard) this.forgetCard(groupId, record.readyCard);
    await this.signIn.signOut(groupId, VISIBILITY_SIGN_IN);
    this.store.deleteVisibility(groupId);
    return this.view(groupId);
  }

  /** The sites the workspace's Google account can see in Search Console, to choose from. */
  async googleSites(groupId: string): Promise<GoogleSite[]> {
    const answer = (await this.google(groupId, "GET", "/sites")) as { siteEntry?: { siteUrl?: unknown; permissionLevel?: unknown }[] };
    const chosen = new Set(this.store.visibilitySites(groupId).map((site) => site.siteUrl));
    return (answer.siteEntry ?? [])
      .filter((entry) => typeof entry.siteUrl === "string" && entry.permissionLevel !== "siteUnverifiedUser")
      .map((entry) => ({
        siteUrl: entry.siteUrl as string,
        ...siteLabel(entry.siteUrl as string),
        permission: String(entry.permissionLevel ?? ""),
        chosen: chosen.has(entry.siteUrl as string),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  /** Keep the sites the person chose, and read the new ones from Google in the background. */
  async chooseSites(groupId: string, body: unknown): Promise<VisibilityView> {
    const { sites } = SitesInput.parse(body);
    const offered = new Map((await this.googleSites(groupId)).map((site) => [site.siteUrl, site]));
    const missing = sites.filter((site) => !offered.has(site));
    if (missing.length > 0) throw new CatervasError(400, `This Google account cannot read ${missing[0]} in Search Console.`);
    this.store.saveVisibility(groupId, {}, this.now());
    this.store.setVisibilitySites(groupId, [...new Set(sites)].map((siteUrl) => ({ siteUrl, permission: offered.get(siteUrl)!.permission })), this.now());
    void this.refresh(groupId).catch(() => undefined);
    return this.view(groupId);
  }

  saveBrand(groupId: string, body: unknown): Promise<VisibilityView> {
    const brand = BrandInput.parse(body);
    this.store.saveVisibility(groupId, { brand }, this.now());
    return this.view(groupId);
  }

  saveSettings(groupId: string, body: unknown): Promise<VisibilityView> {
    const { refreshTime } = VisibilitySettingsInput.parse(body);
    this.store.saveVisibility(groupId, { refreshTime }, this.now());
    return this.view(groupId);
  }

  /**
   * The report of one site, from the numbers kept: the last 7 days against the 7 before, the daily totals over the
   * range, and the top searches and pages of the last 4 weeks against the 4 before. Reading it takes away the card
   * that said the first report was ready.
   */
  report(groupId: string, siteUrl: string, range: unknown): VisibilityReport {
    if (!this.store.visibilitySites(groupId).some((site) => site.siteUrl === siteUrl)) {
      throw new CatervasError(404, "This site is not one of the workspace's sites in Visibility.");
    }
    const record = this.store.getVisibility(groupId);
    if (record?.readyCard) this.forgetCard(groupId, record.readyCard);
    const lastDay = this.store.lastVisibilityDay(groupId, siteUrl);
    if (!lastDay) return { siteUrl, lastDay: null, week: null, weekBefore: null, days: [], queries: [], pages: [], nearFirstPage: [] };
    const span = { "28d": 28, "3m": 91, "16m": 486 }[ReportRange.parse(range)];
    const days = this.store.visibilityDays(groupId, siteUrl, addDays(lastDay, -(span - 1)), lastDay);
    const week = total(this.store.visibilityDays(groupId, siteUrl, addDays(lastDay, -6), lastDay));
    const weekBefore = total(this.store.visibilityDays(groupId, siteUrl, addDays(lastDay, -13), addDays(lastDay, -7)));
    const thisWeek = weekOf(lastDay);
    const rows = (dimension: "query" | "page", limit: number): ReportRow[] => {
      const now = this.store.visibilityTop(groupId, siteUrl, dimension, addDays(thisWeek, -21), thisWeek, limit);
      const before = new Map(this.store.visibilityTop(groupId, siteUrl, dimension, addDays(thisWeek, -49), addDays(thisWeek, -28), limit * 4).map((row) => [row.key, row.clicks]));
      return now.map((row) => ({ ...withRate(row), key: row.key, clicksBefore: before.get(row.key) ?? 0 }));
    };
    const queries = rows("query", 500);
    return {
      siteUrl,
      lastDay,
      week,
      weekBefore,
      days,
      queries: queries.slice(0, 50),
      pages: rows("page", 50),
      nearFirstPage: queries
        .filter((row) => row.position >= 8 && row.position <= 20)
        .sort((a, b) => b.impressions - a.impressions)
        .slice(0, 20),
    };
  }

  /** Look at every workspace with sites, and refresh those whose time has come. */
  async tick(): Promise<void> {
    for (const record of this.store.listVisibility()) {
      if (this.going.has(record.groupId) || !this.due(record)) continue;
      if (this.store.visibilitySites(record.groupId).length === 0) continue;
      if (!this.signIn.isSignedIn(record.groupId, VISIBILITY_SIGN_IN)) continue;
      await this.refresh(record.groupId).catch(() => undefined);
    }
  }

  /** Whether a workspace's daily refresh is due: its time passed since the last refresh that worked, and no retry waits. */
  due(record: VisibilityRecord): boolean {
    const now = this.now();
    const last = previousWake({ days: [0, 1, 2, 3, 4, 5, 6], time: record.refreshTime }, new Date(now))?.getTime() ?? null;
    if (last === null) return false;
    if ((record.lastSuccessAt ?? 0) >= last) return false;
    if (record.lastAttemptAt !== null && record.lastAttemptAt >= last && now - record.lastAttemptAt < HOUR_MS) return false;
    return true;
  }

  /** Read every site of a workspace from Google: in full for a site never read, else the last days and weeks again. */
  async refresh(groupId: string): Promise<VisibilityView> {
    if (this.going.has(groupId)) throw new CatervasError(409, "Visibility is reading this workspace's numbers from Google already.");
    this.going.add(groupId);
    const at = this.now();
    let firstReport = false;
    try {
      for (const site of this.store.visibilitySites(groupId)) {
        const full = site.importedAt === null;
        await this.read(groupId, site.siteUrl, full);
        if (full) {
          this.store.noteVisibilityImport(groupId, site.siteUrl, this.now());
          firstReport = true;
        }
      }
      this.store.noteVisibilityRefresh(groupId, { at, ok: true, error: null });
      if (firstReport) this.tellReady(groupId);
    } catch (error) {
      this.store.noteVisibilityRefresh(groupId, { at, ok: false, error: (error as Error).message });
      throw error;
    } finally {
      this.going.delete(groupId);
    }
    return this.view(groupId);
  }

  private async read(groupId: string, siteUrl: string, full: boolean): Promise<void> {
    const today = dayOf(this.now());
    const from = full ? addDays(today, -MONTHS_KEPT * 30 - 6) : addDays(today, -DAYS_AGAIN);
    const daily = await this.query(groupId, siteUrl, { startDate: from, endDate: today, dimensions: ["date"], rowLimit: 25000, dataState: "all" });
    this.store.putVisibilityDays(groupId, siteUrl, daily.map((row) => ({ day: row.keys[0]!, clicks: row.clicks, impressions: row.impressions, position: row.position })));
    const weeks = full ? WEEKS_FIRST : WEEKS_AGAIN;
    for (let back = weeks - 1; back >= 0; back--) {
      const week = addDays(weekOf(today), -7 * back);
      const end = addDays(week, 6) < today ? addDays(week, 6) : today;
      for (const [dimension, limit] of [["query", TOP_QUERIES], ["page", TOP_PAGES]] as const) {
        const rows = await this.query(groupId, siteUrl, { startDate: week, endDate: end, dimensions: [dimension], rowLimit: limit, dataState: "all" });
        this.store.putVisibilityWeek(groupId, siteUrl, week, dimension, rows.map((row) => ({ key: row.keys[0]!, clicks: row.clicks, impressions: row.impressions, position: row.position })));
      }
    }
  }

  private async query(groupId: string, siteUrl: string, body: Record<string, unknown>): Promise<(SearchRow & { keys: string[] })[]> {
    const answer = (await this.google(groupId, "POST", `/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, body)) as { rows?: unknown[] };
    return (answer.rows ?? []).flatMap((raw) => {
      const row = raw as { keys?: unknown; clicks?: unknown; impressions?: unknown; position?: unknown };
      if (!Array.isArray(row.keys) || typeof row.keys[0] !== "string") return [];
      return [{ keys: row.keys as string[], clicks: Number(row.clicks) || 0, impressions: Number(row.impressions) || 0, position: Number(row.position) || 0 }];
    });
  }

  /** One call to Search Console with the workspace's sign-in, renewed once if Google says it no longer works. */
  private async google(groupId: string, method: "GET" | "POST", path: string, body?: unknown): Promise<unknown> {
    for (const renew of [false, true]) {
      const token = await this.signIn.accessToken(groupId, VISIBILITY_SIGN_IN, renew);
      if (!token) {
        throw new CatervasError(
          401,
          this.signIn.hasLapsed(groupId, VISIBILITY_SIGN_IN)
            ? "Google ended this workspace's sign-in to Search Console. Press Connect Google Search Console to sign in again."
            : "This workspace is not connected to Google Search Console. Press Connect Google Search Console first.",
        );
      }
      let response: Response;
      try {
        response = await this.fetcher(`${this.serviceUrl}${path}`, {
          method,
          headers: { authorization: `Bearer ${token}`, accept: "application/json", ...(body !== undefined && { "content-type": "application/json" }) },
          ...(body !== undefined && { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch {
        throw new CatervasError(502, "Catervas could not reach Google Search Console. It tries again later.");
      }
      if (response.status === 401 && !renew) continue;
      const answer = await response.json().catch(() => null);
      if (!response.ok) throw new CatervasError(response.status === 401 ? 401 : 502, googleSaid(response.status, answer));
      return answer;
    }
    throw new CatervasError(401, "Google no longer accepts this workspace's sign-in. Press Connect Google Search Console to sign in again.");
  }

  /** The first report is ready: a card on Waiting on you for the person who connected, which goes once the report is read. */
  private tellReady(groupId: string): void {
    const record = this.store.getVisibility(groupId);
    if (!record || record.readyCard) return;
    const card = this.kanban.addCard(
      groupId,
      {
        title: "Your first Visibility report is ready",
        description: "Visibility read your site's numbers from Google Search Console. Open Apps, then Visibility, to see them. This card goes away by itself when someone opens the report.",
        assignee: record.connectedBy ? `person:${record.connectedBy}` : "owner",
      },
      null,
    );
    this.store.setVisibilityCard(groupId, card.id);
  }

  private forgetCard(groupId: string, cardId: string): void {
    try {
      this.kanban.removeCard(groupId, cardId);
    } catch {
      // The person deleted it already.
    }
    this.store.setVisibilityCard(groupId, null);
  }
}
