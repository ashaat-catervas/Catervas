import {
  BrushCleaning,
  Bug,
  CalendarCheck,
  ChartColumn,
  CircleDot,
  FileText,
  FlaskConical,
  GitPullRequest,
  Kanban,
  Lightbulb,
  ListChecks,
  ListFilter,
  Mail,
  Megaphone,
  Microscope,
  Repeat,
  Rocket,
  ShieldCheck,
  Split,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { LoopSymbol } from "@catervas/daemon";

/**
 * The line symbol drawn for each of a loop template's symbols, from the same set as the rest of the dashboard, with
 * the words a screen reader says for it in the chooser. The board and the megaphone are the ones the directory uses
 * for projects and for sales and marketing. The order is the chooser's.
 */
export const LOOP_SYMBOL_ICONS: Record<
  LoopSymbol,
  { icon: LucideIcon; words: string }
> = {
  loop: { icon: Repeat, words: "Loop" },
  board: { icon: Kanban, words: "Board" },
  bug: { icon: Bug, words: "Bug" },
  triage: { icon: ListFilter, words: "Sorting" },
  investigate: { icon: Microscope, words: "Investigation" },
  tidy: { icon: BrushCleaning, words: "Tidying" },
  announce: { icon: Megaphone, words: "Announcement" },
  split: { icon: Split, words: "Splitting" },
  tests: { icon: FlaskConical, words: "Tests" },
  issues: { icon: CircleDot, words: "Issues" },
  review: { icon: GitPullRequest, words: "Pull request" },
  checklist: { icon: ListChecks, words: "Checklist" },
  page: { icon: FileText, words: "Page" },
  mail: { icon: Mail, words: "Email" },
  calendar: { icon: CalendarCheck, words: "Calendar" },
  chart: { icon: ChartColumn, words: "Numbers" },
  idea: { icon: Lightbulb, words: "Idea" },
  repair: { icon: Wrench, words: "Repair" },
  launch: { icon: Rocket, words: "Launch" },
  safety: { icon: ShieldCheck, words: "Safety" },
};

export const LOOP_SYMBOL_CHOICES = Object.keys(
  LOOP_SYMBOL_ICONS,
) as LoopSymbol[];

/** A symbol's icon, or the loop's own for one this dashboard does not know, as from a newer daemon. */
export function loopSymbolIcon(symbol: string): LucideIcon {
  return (
    (LOOP_SYMBOL_ICONS as Record<string, { icon: LucideIcon } | undefined>)[
      symbol
    ]?.icon ?? Repeat
  );
}
