import type { AgentView, GroupView } from "@catervas/daemon";
import { itemsOf } from "./workspaceItems";

/** The switcher's choice for the agents that belong to no workspace. */
export const LOOSE_SPACE = "loose";

/** The places on the dark rail, top to bottom, as the owner settled them on 2026-11-22; Sheets and slides ("files") since 2026-11-25. */
export type Place = "home" | "waiting" | "agents" | "pages" | "files" | "board" | "email" | "jobs" | "whiteboards" | "visibility" | "design-system" | "library" | "voice" | "settings";

/** What these choices read of the dashboard's state. */
interface SpaceState {
  space: string | null;
  groups: GroupView[];
  agents: AgentView[];
}

interface PageState {
  page: string;
  workspaceTab: string;
  /** The page, spreadsheet or design that is open, so that a spreadsheet, slides or a creative counts as Sheets and slides. */
  selectedItem?: { groupId: string; itemId: string } | null;
  groups?: GroupView[];
  /** The place the person was in when the open page, spreadsheet or design was opened, which it stays in. */
  itemPlace?: Place | null;
}

/** Whether the open item is a spreadsheet, slides or a creative rather than a page. */
function openItemIsFile(state: PageState): boolean {
  const open = state.selectedItem;
  if (!open || !state.groups) return false;
  const group = state.groups.find((each) => each.id === open.groupId);
  const item = group ? itemsOf(group)?.find((each) => each.id === open.itemId) : undefined;
  return item !== undefined && item.kind !== "page";
}

/** The agents that belong to no workspace. */
export function looseAgents(agents: AgentView[], groups: GroupView[]): AgentView[] {
  return agents.filter((agent) => !groups.some((group) => group.members.includes(agent.id)));
}

/**
 * The workspace on screen. What was chosen last is kept while it still exists; otherwise the first workspace,
 * or the agents in no workspace when there is no workspace at all.
 */
export function spaceOn(state: SpaceState): string | null {
  const { space, groups, agents } = state;
  if (space === LOOSE_SPACE && looseAgents(agents, groups).length > 0) return LOOSE_SPACE;
  if (space && groups.some((group) => group.id === space)) return space;
  if (groups[0]) return groups[0].id;
  return looseAgents(agents, groups).length > 0 ? LOOSE_SPACE : null;
}

/** The workspace on screen when it is a workspace, or null for the agents in no workspace and for nothing at all. */
export function workspaceOnScreen(state: SpaceState): string | null {
  const space = spaceOn(state);
  return space === LOOSE_SPACE ? null : space;
}

/** The agents of the workspace on screen. */
export function agentsOn(space: string | null, agents: AgentView[], groups: GroupView[]): AgentView[] {
  if (space === null) return [];
  if (space === LOOSE_SPACE) return looseAgents(agents, groups);
  const group = groups.find((each) => each.id === space);
  return group ? agents.filter((agent) => group.members.includes(agent.id)) : [];
}

/**
 * The place a page, spreadsheet or design opens in: the place the person is in. In the Pages or the Sheets and slides
 * place, and where the state names no place, it is null, so that the item counts as Pages or Sheets and slides by its
 * kind, as an item opened from those lists always did.
 */
export function itemPlaceFor(state: PageState): Place | null {
  const here = placeOf(state);
  return here === "pages" || here === "files" ? null : here;
}

/** Which place on the rail the open page belongs to. */
export function placeOf(state: PageState): Place | null {
  switch (state.page) {
    case "home":
      return "home";
    case "waiting":
      return "waiting";
    case "agents":
      return "agents";
    case "item":
      // A page or slides opened from a list beside an agent, from a chat or from a card stays in the place it was
      // opened from, so that the agents stay in the sidebar (owner, 9 December 2026). Only one opened with nothing
      // remembered, such as from a link or a bookmark, counts as Pages or as Sheets and slides.
      return state.itemPlace ?? (openItemIsFile(state) ? "files" : "pages");
    case "deleted":
      return "pages";
    case "board":
      return "whiteboards";
    case "library":
      return "library";
    case "voice":
      return "voice";
    case "settings":
    case "discord":
      return "settings";
    case "groups":
      return state.workspaceTab === "board" || state.workspaceTab === "list"
        ? "board"
        : state.workspaceTab === "email"
          ? "email"
        : state.workspaceTab === "jobs"
          ? "jobs"
          : state.workspaceTab === "items" || state.workspaceTab === "pages"
            ? "pages"
            : state.workspaceTab === "files"
              ? "files"
            : state.workspaceTab === "whiteboards"
              ? "whiteboards"
              : state.workspaceTab === "visibility"
                ? "visibility"
                : state.workspaceTab === "design-system"
                  ? "design-system"
                  : "home";
    default:
      return null;
  }
}

