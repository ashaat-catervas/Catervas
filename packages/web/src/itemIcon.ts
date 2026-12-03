import { FileText, GalleryVerticalEnd, Image, Sheet, type LucideIcon } from "lucide-react";
import { itemWord, type Makeable, type WorkspaceItemSummary } from "./workspaceItems";

/** The icon for each thing a workspace keeps. Slides are a stack of pages; a creative is a picture. */
export const MAKE_ICON: Record<Makeable, LucideIcon> = {
  page: FileText,
  spreadsheet: Sheet,
  slides: GalleryVerticalEnd,
  creative: Image,
};

export function iconFor(item: Pick<WorkspaceItemSummary, "kind" | "madeAs">): LucideIcon {
  return MAKE_ICON[itemWord(item)];
}

/**
 * The colour of each kind's symbol, as on the website: pages blue,
 * spreadsheets green, slides and creatives orange. Whiteboards are purple and
 * folders amber. The colours are in styles.css (--color-kind-…).
 */
export const MAKE_TONE: Record<Makeable, string> = {
  page: "text-kind-page",
  spreadsheet: "text-kind-spreadsheet",
  slides: "text-kind-design",
  creative: "text-kind-design",
};
export const WHITEBOARD_TONE = "text-kind-whiteboard";
export const FOLDER_TONE = "text-kind-folder";

export function toneFor(item: Pick<WorkspaceItemSummary, "kind" | "madeAs">): string {
  return MAKE_TONE[itemWord(item)];
}
