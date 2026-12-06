import { queryRank } from "./itemSearch";

/**
 * What the command bar acts in, and the name it gives a new card or page (card kcard_39c9d2e84a). Kept apart from the
 * bar so that the rules are tested on their own.
 */

/** The workspace the command bar acts in: the one open on screen, the one of the page open, or the only one there is. */
export function commandWorkspace(state: {
  page: string;
  selectedGroupId: string | null;
  selectedItem: { groupId: string } | null;
  groups: { id: string }[];
}): string | null {
  if (state.page === "groups" && state.selectedGroupId !== null && state.groups.some((group) => group.id === state.selectedGroupId)) return state.selectedGroupId;
  if (state.page === "item" && state.selectedItem) return state.selectedItem.groupId;
  return state.groups.length === 1 ? state.groups[0]!.id : null;
}

/** The name a new card or page gets from what was typed: the words, tidied, or null when too little was typed. */
export function newThingTitle(typed: string): string | null {
  const words = typed.replace(/\s+/g, " ").trim().replace(/^(new|make|add)\s+(card|page)\s*:?\s*/i, "");
  return words.length >= 2 ? words.slice(0, 200) : null;
}

/** The fewest letters typed before the command bar searches the text of the pages: each search reads every page. */
export const PAGE_TEXT_MIN_LETTERS = 3;

/**
 * The pages to list in the command bar as found by the words inside them (card kcard_c288074ce2): those Catervas
 * found by a line of their text, leaving out the pages the bar already lists because their name matches. Each comes
 * with the line to show beside its name.
 */
export function pagesFoundInside(
  hits: { id: string; name: string; line: { text: string } | null }[],
  listedByName: (pageId: string) => boolean,
): { id: string; name: string; line: string }[] {
  return hits.filter((hit) => hit.line !== null && !listedByName(hit.id)).map((hit) => ({ id: hit.id, name: hit.name, line: hit.line!.text }));
}

/**
 * How well a command bar entry matches what was typed, lowest first. "New card" and "New page" hold the words typed
 * in their names, so by name alone they come before a page found only by a line of its text. They come after
 * everything found instead, so that Enter opens what was found and never makes something by mistake.
 */
export function commandRank(entry: { label: string; makesNew?: boolean }, query: string): number {
  return entry.makesNew ? 5 : queryRank(entry, query);
}
