import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GroupView, KanbanBoard } from "../src/index.js";
import { Store } from "../src/store.js";
import { Visibility, dayOf, weekOf, type VisibilityRecord, type VisibilityReport, type VisibilityView } from "../src/visibility.js";
import { FakeGoogle } from "./fakes.js";
import { Client, boot, tempHome } from "./helpers.js";

/*
 * Visibility reads a workspace's Google Search Console numbers. A stand-in for Google signs people in and answers the
 * two Search Console calls Visibility makes, so that the tests can check what was asked and what was kept.
 */

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const SITE = "sc-domain:harbourbakery.com";
const DAY_MS = 86_400_000;

let home: string;
let client: Client;
let google: FakeGoogle;

const addDays = (day: string, days: number) => dayOf(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS);

async function workspace(name: string): Promise<GroupView> {
  return client.call<GroupView>("POST", "/api/groups", { name });
}

/** Press Connect Google Search Console for a workspace, and approve on Google's page as the given person. */
async function connect(groupId: string, as: string): Promise<{ page: string; link: URL }> {
  const { url } = await client.call<{ url: string }>("POST", `/api/groups/${groupId}/visibility/connect`);
  const approve = await fetch(`${url}&login=${as}`, { redirect: "manual" });
  const location = approve.headers.get("location");
  if (!location) throw new Error(`Google's stand-in refused: ${await approve.text()}`);
  const back = await fetch(location);
  return { page: await back.text(), link: new URL(url) };
}

const view = (groupId: string) => client.call<VisibilityView>("GET", `/api/groups/${groupId}/visibility`);

async function imported(groupId: string): Promise<VisibilityView> {
  for (let tries = 0; tries < 200; tries++) {
    const seen = await view(groupId);
    if (seen.sites.length > 0 && seen.sites.every((site) => site.importedAt !== null) && !seen.refresh.running) return seen;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("The import did not finish.");
}

beforeAll(async () => {
  google = new FakeGoogle();
  await google.start();
  // Google's newest numbers are two days old.
  google.searchLastDay = dayOf(Date.now() - 2 * DAY_MS);
  google.searchSites.set("alice", [
    { siteUrl: SITE, permissionLevel: "siteOwner" },
    { siteUrl: "https://shop.harbourbakery.com/", permissionLevel: "siteFullUser" },
    { siteUrl: "https://someone-else.example/", permissionLevel: "siteUnverifiedUser" },
  ]);
  home = tempHome();
  client = await boot(home, undefined, {
    google: { ...google.endpoints, serviceOrigin: google.origin, app: { clientId: google.clientId } },
  });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  await google.stop();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("connecting Google Search Console to a workspace", () => {
  it("asks Google only for reading Search Console, and keeps the sign-in for the workspace", async () => {
    const group = await workspace("Harbour Bakery");
    expect((await view(group.id)).google).toEqual({ connected: false, lapsed: false, way: "own" });
    const { page, link } = await connect(group.id, "alice");
    expect(page).toContain("Connected");
    expect(link.searchParams.get("scope")).toBe(SCOPE);
    expect(link.searchParams.get("access_type")).toBe("offline");
    expect((await view(group.id)).google.connected).toBe(true);
    // Another workspace has no sign-in of its own.
    const other = await workspace("Someone else");
    expect((await view(other.id)).google.connected).toBe(false);
    await expect(client.call("GET", `/api/groups/${other.id}/visibility/google-sites`)).rejects.toMatchObject({ status: 401 });
  });

  it("offers the sites the Google account can read, and leaves out those it cannot", async () => {
    const group = await workspace("Sites");
    await connect(group.id, "alice");
    const sites = await client.call<{ siteUrl: string; label: string; kind: string }[]>("GET", `/api/groups/${group.id}/visibility/google-sites`);
    expect(sites.map(({ siteUrl, label, kind }) => ({ siteUrl, label, kind }))).toEqual([
      { siteUrl: SITE, label: "harbourbakery.com", kind: "domain" },
      { siteUrl: "https://shop.harbourbakery.com/", label: "shop.harbourbakery.com", kind: "prefix" },
    ]);
    await expect(client.call("PUT", `/api/groups/${group.id}/visibility/sites`, { sites: ["https://someone-else.example/"] })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("cannot read https://someone-else.example/"),
    });
  });
});

describe("reading a site's numbers", () => {
  let groupId: string;
  let report: VisibilityReport;

  beforeAll(async () => {
    groupId = (await workspace("Import")).id;
    await connect(groupId, "alice");
    google.searchRequests.length = 0;
    await client.call("PUT", `/api/groups/${groupId}/visibility/sites`, { sites: [SITE] });
    await imported(groupId);
  });

  it("reads 16 months of daily totals and 13 weeks of top searches and pages, once", () => {
    const queries = google.searchRequests.filter((each) => each.method === "POST");
    const daily = queries.filter((each) => each.body.dimensions[0] === "date");
    expect(daily).toHaveLength(1);
    expect(daily[0]!.path).toBe(`/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`);
    expect(daily[0]!.body.startDate <= addDays(dayOf(Date.now()), -485)).toBe(true);
    expect(queries.filter((each) => each.body.dimensions[0] === "query")).toHaveLength(13);
    expect(queries.filter((each) => each.body.dimensions[0] === "page")).toHaveLength(13);
    // Each week runs from a Monday.
    for (const each of queries.filter((one) => one.body.dimensions[0] === "query")) expect(weekOf(each.body.startDate)).toBe(each.body.startDate);
  });

  it("puts a card on Waiting on you when the first report is ready, which goes once the report is read", async () => {
    const title = "Your first Visibility report is ready";
    const before = (await client.call<KanbanBoard>("GET", `/api/groups/${groupId}/kanban`)).cards.filter((card) => card.title === title);
    expect(before).toHaveLength(1);
    report = await client.call<VisibilityReport>("GET", `/api/groups/${groupId}/visibility/report?site=${encodeURIComponent(SITE)}`);
    const after = (await client.call<KanbanBoard>("GET", `/api/groups/${groupId}/kanban`)).cards.filter((card) => card.title === title);
    expect(after).toEqual([]);
  });

  it("reports the last 7 days against the 7 before, from the numbers kept", () => {
    const last = google.searchLastDay;
    expect(report.lastDay).toBe(last);
    const clicks = (from: number, to: number) => {
      let sum = 0;
      for (let back = from; back <= to; back++) sum += 10 + Number(addDays(last, -back).slice(8, 10));
      return sum;
    };
    expect(report.week!.clicks).toBe(clicks(0, 6));
    expect(report.weekBefore!.clicks).toBe(clicks(7, 13));
    expect(report.week!.position).toBe(10);
    expect(report.days).toHaveLength(28);
  });

  it("lists the top searches, and those closest to Google's first page", () => {
    expect(report.queries.map((row) => row.key)).toEqual(["sourdough near me", "harbour bakery", "wedding cakes"]);
    expect(report.queries[0]!.clicks).toBe(30 * 4);
    expect(report.queries[0]!.ctr).toBeCloseTo(0.1);
    expect(report.nearFirstPage.map((row) => row.key)).toEqual(["sourdough near me"]);
    expect(report.pages.map((row) => row.key)).toEqual(["https://harbourbakery.com/", "https://harbourbakery.com/menu"]);
  });

  it("reads only the last days and weeks again on a refresh", async () => {
    google.searchRequests.length = 0;
    await client.call("POST", `/api/groups/${groupId}/visibility/refresh`);
    const queries = google.searchRequests.filter((each) => each.method === "POST");
    const daily = queries.filter((each) => each.body.dimensions[0] === "date");
    expect(daily).toHaveLength(1);
    expect(daily[0]!.body.startDate).toBe(addDays(dayOf(Date.now()), -10));
    expect(queries.filter((each) => each.body.dimensions[0] === "query")).toHaveLength(2);
  });

  it("keeps Google's refusal as the refresh's error, in plain words", async () => {
    google.searchRefuse = 403;
    try {
      await expect(client.call("POST", `/api/groups/${groupId}/visibility/refresh`)).rejects.toMatchObject({ status: 502 });
    } finally {
      google.searchRefuse = null;
    }
    expect((await view(groupId)).refresh.lastError).toContain("may not read that site");
  });

  it("refuses a report of a site the workspace did not choose", async () => {
    await expect(client.call("GET", `/api/groups/${groupId}/visibility/report?site=${encodeURIComponent("https://shop.harbourbakery.com/")}`)).rejects.toMatchObject({ status: 404 });
  });
});

describe("the brand and the settings", () => {
  it("suggests a brand from the site, keeps the one the person saves, and refuses one without a name", async () => {
    const group = await workspace("Brand");
    await connect(group.id, "alice");
    const chosen = await client.call<VisibilityView>("PUT", `/api/groups/${group.id}/visibility/sites`, { sites: [SITE] });
    expect(chosen.brand).toBeNull();
    expect(chosen.brandSuggestion).toEqual({ name: "Harbourbakery", otherNames: ["harbourbakery.com"], competitors: [], exclude: [] });
    const brand = { name: "Harbour Bakery", otherNames: ["Harbour Bakes"], competitors: ["Dockside Bread"], exclude: ["harbour (a port)"] };
    expect((await client.call<VisibilityView>("PUT", `/api/groups/${group.id}/visibility/brand`, brand)).brand).toEqual(brand);
    await expect(client.call("PUT", `/api/groups/${group.id}/visibility/brand`, { name: " " })).rejects.toMatchObject({ status: 400 });
    expect((await client.call<VisibilityView>("PUT", `/api/groups/${group.id}/visibility/settings`, { refreshTime: "07:30" })).refresh.time).toBe("07:30");
    await expect(client.call("PUT", `/api/groups/${group.id}/visibility/settings`, { refreshTime: "7pm" })).rejects.toMatchObject({ status: 400 });
    await imported(group.id);
  });
});

describe("disconnecting", () => {
  it("asks Google to end the sign-in and deletes every number kept", async () => {
    const group = await workspace("Disconnect");
    await connect(group.id, "alice");
    await client.call("PUT", `/api/groups/${group.id}/visibility/sites`, { sites: [SITE] });
    await imported(group.id);
    const revokedBefore = google.revoked.length;
    const after = await client.call<VisibilityView>("DELETE", `/api/groups/${group.id}/visibility/connect`);
    expect(after.google.connected).toBe(false);
    expect(after.sites).toEqual([]);
    expect(google.revoked.length).toBe(revokedBefore + 1);
  });
});

describe("the daily refresh's time", () => {
  const record = (change: Partial<VisibilityRecord>): VisibilityRecord => ({
    groupId: "grp_x",
    brand: { name: "", otherNames: [], competitors: [], exclude: [] },
    refreshTime: "06:00",
    connectedBy: null,
    createdAt: 0,
    lastAttemptAt: null,
    lastSuccessAt: null,
    lastError: null,
    readyCard: null,
    ...change,
  });

  it("is due once its time has passed since the last refresh that worked, and waits an hour after a failure", () => {
    const dir = tempHome();
    const store = new Store(path.join(dir, "catervas.db"));
    try {
      const at = new Date(2026, 11, 5, 9, 0).getTime();
      const visibility = new Visibility(store, {} as never, {} as never, "https://example.invalid", () => at);
      const sixToday = new Date(2026, 11, 5, 6, 0).getTime();
      expect(visibility.due(record({}))).toBe(true);
      expect(visibility.due(record({ lastSuccessAt: sixToday + 60_000 }))).toBe(false);
      expect(visibility.due(record({ lastSuccessAt: sixToday - 60_000 }))).toBe(true);
      expect(visibility.due(record({ lastAttemptAt: at - 30 * 60_000, lastError: "no" }))).toBe(false);
      expect(visibility.due(record({ lastAttemptAt: at - 90 * 60_000, lastError: "no" }))).toBe(true);
    } finally {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
