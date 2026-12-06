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
