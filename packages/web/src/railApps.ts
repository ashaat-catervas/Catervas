import { useEffect, useState } from "react";

/**
 * Which places sit on the dark rail and which wait behind its Apps button, in the order the person put them.
 * Home and Waiting on you always stay at the top of the rail, and Voice and Settings at its foot, so only these move.
 * The owner's wish of 2026-11-27: a short rail, with the Board and Schedule behind Apps, that the person can
 * rearrange by dragging. Calendar and Email were among them until 29 November 2026, when they left for the launch; a
 * saved layout that still names them is read without them.
 */
export type RailApp = "pages" | "files" | "board" | "jobs" | "whiteboards" | "visibility" | "library";

/** Every place that can move, in the order a new browser shows them. */
export const RAIL_APPS: RailApp[] = ["pages", "files", "board", "jobs", "whiteboards", "visibility", "library"];

/** What a new browser keeps behind Apps. */
export const IN_APPS_AT_FIRST: RailApp[] = ["board", "jobs", "whiteboards", "visibility"];

export interface RailLayout {
  /** The places on the rail, from top to bottom. */
  rail: RailApp[];
  /** The places behind Apps, from top to bottom. */
  apps: RailApp[];
}

export const RAIL_LAYOUT_KEY = "catervas.rail.apps";

function isRailApp(value: unknown): value is RailApp {
  return typeof value === "string" && (RAIL_APPS as string[]).includes(value);
}

/**
 * The layout saved in this browser. The saved lists keep every place, even one this Catervas does not offer, so a
 * host without the Schedule does not lose where the person put it. A place in neither list, such as one added to Catervas
 * later, takes the side and order it has in a new browser.
 */
export function railLayoutFrom(saved: string | null): RailLayout {
  let rail: RailApp[] = [];
  let apps: RailApp[] = [];
  try {
    const parsed = saved === null ? null : (JSON.parse(saved) as unknown);
    if (parsed && typeof parsed === "object") {
      const { rail: savedRail, apps: savedApps } = parsed as { rail?: unknown; apps?: unknown };
      if (Array.isArray(savedRail)) rail = savedRail.filter(isRailApp);
      if (Array.isArray(savedApps)) apps = savedApps.filter((each): each is RailApp => isRailApp(each) && !rail.includes(each));
    }
  } catch {
    // A broken saved value counts as none.
  }
  rail = [...new Set(rail)];
  apps = [...new Set(apps)];
  for (const place of RAIL_APPS) {
    if (rail.includes(place) || apps.includes(place)) continue;
    const side = IN_APPS_AT_FIRST.includes(place) ? apps : rail;
    // Behind the lowest of the places that come before it in a new browser, so it lands near where it would have been.
    const earlier = RAIL_APPS.slice(0, RAIL_APPS.indexOf(place)).map((each) => side.indexOf(each));
    side.splice(Math.max(-1, ...earlier) + 1, 0, place);
  }
  return { rail, apps };
}

/**
 * Moves a place to the rail or behind Apps. With `before`, it goes just above that place on the side it moves to;
 * without it, to the end of that side. Moving a place onto itself changes nothing.
 */
export function movePlace(layout: RailLayout, place: RailApp, to: keyof RailLayout, before: RailApp | null = null): RailLayout {
  if (before === place) return layout;
  const rail = layout.rail.filter((each) => each !== place);
  const apps = layout.apps.filter((each) => each !== place);
  const side = to === "rail" ? rail : apps;
  const at = before === null ? -1 : side.indexOf(before);
  if (at === -1) side.push(place);
  else side.splice(at, 0, place);
  return { rail, apps };
}

const listeners = new Set<(layout: RailLayout) => void>();

function readLayout(): RailLayout {
  try {
    return railLayoutFrom(localStorage.getItem(RAIL_LAYOUT_KEY));
  } catch {
    return railLayoutFrom(null);
  }
}

function saveLayout(next: RailLayout): void {
  try {
    localStorage.setItem(RAIL_LAYOUT_KEY, JSON.stringify(next));
  } catch {
    // The choice still holds for this visit.
  }
  for (const listener of listeners) listener(next);
}

/** The rail's layout, remembered in this browser for every workspace, and the way to change it. */
export function useRailLayout(): [RailLayout, (next: RailLayout) => void] {
  const [layout, setLayout] = useState<RailLayout>(readLayout);
  useEffect(() => {
    listeners.add(setLayout);
    return () => {
      listeners.delete(setLayout);
    };
  }, []);
  return [layout, saveLayout];
}
