import type { PageConnections } from "@catervas/daemon";
import { pagesOf, pageTrail, type PageSummary } from "./pageTree";
import type { WorkspaceItemSummary } from "./workspaceItems";

/*
 * What a page is connected to (connected pages, stage 3): the words of the "Connected" line, the columns it opens
 * to, and the pages offered when "@" is typed in a page. Kept apart from the screens so that it can be tested alone.
 */

/** How many entries each column shows before "and N more". */
export const COLUMN_SHOWS = 5;

/**
 * The words of the closed "Connected" line, such as "inside Board · 1 inside · links to 3 · linked from 4". A kind
 * of connection the page does not have is left out; a page connected to nothing says so.
 */
export function connectedSummary(connections: Pick<PageConnections, "inside" | "pagesInside" | "linksTo" | "linkedFrom">): string {
  const parts: string[] = [];
  if (connections.inside) parts.push(`inside ${connections.inside.name}`);
  if (connections.pagesInside.length > 0) parts.push(`${connections.pagesInside.length} inside`);
  if (connections.linksTo.length > 0) parts.push(`links to ${connections.linksTo.length}`);
  if (connections.linkedFrom.length > 0) parts.push(`linked from ${connections.linkedFrom.length}`);
  return parts.length > 0 ? parts.join(" · ") : "not connected to other pages yet";
}

/** How many connections a page has in all, for the phone's button "Connected · 9". */
export function connectedCount(connections: Pick<PageConnections, "inside" | "pagesInside" | "linksTo" | "linkedFrom">): number {
  return (connections.inside ? 1 : 0) + connections.pagesInside.length + connections.linksTo.length + connections.linkedFrom.length;
}

/** What a column shows: its first entries, or all of them once opened, and how many more "and N more" offers. */
export function columnShown<T>(entries: T[], showAll: boolean, most = COLUMN_SHOWS): { shown: T[]; more: number } {
  if (showAll || entries.length <= most) return { shown: entries, more: 0 };
  return { shown: entries.slice(0, most), more: entries.length - most };
}

/** One page offered when "@" is typed: the page, and the path of the pages it sits inside, shown under its name. */
export interface PageChoice {
  page: PageSummary;
  /** The pages it sits inside, from the top down, such as "Board / Design", or "Top level". */
  where: string;
}

/**
 * The pages whose names hold every word typed after "@", in any case, without the page being written in. Names that
 * begin with what was typed come first, then the others, each by name. At most `most` are given.
 */
export function pageChoices(items: WorkspaceItemSummary[], query: string, exceptId: string | null, most = 8): PageChoice[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const start = query.trim().toLowerCase();
  const found = pagesOf(items).filter((page) => page.id !== exceptId && words.every((word) => page.name.toLowerCase().includes(word)));
  found.sort((a, b) => {
    const aStarts = a.name.toLowerCase().startsWith(start) ? 0 : 1;
    const bStarts = b.name.toLowerCase().startsWith(start) ? 0 : 1;
    return aStarts - bStarts || a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
  return found.slice(0, most).map((page) => {
    const trail = pageTrail(items, page.id).map((each) => each.name);
    return { page, where: trail.length > 0 ? trail.join(" / ") : "Top level" };
  });
}

/** The name a new page made from "@" takes: what was typed, or "New page" when nothing was. */
export function newPageName(query: string): string {
  const name = query.trim().slice(0, 200);
  return name === "" ? "New page" : name;
}

// ---- Whether the "Connected" area is open, remembered in this browser across pages and visits --------------

const OPEN_KEY = "catervas.connected.open";

export function connectedOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberConnectedOpen(open: boolean): void {
  try {
    localStorage.setItem(OPEN_KEY, open ? "1" : "0");
  } catch {
    // The choice still holds for this visit.
  }
}
