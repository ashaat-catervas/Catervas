import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./ui";

/**
 * The page buttons of one column of the board, and of its group on the List: the column shows its newest cards a
 * page at a time, and these step to older and newer ones. Catervas reads each page from the disk when it is asked
 * for, so the page never holds the rest of the column. Shown only when the column holds more than a page.
 */
export function KanbanPager({
  columnName,
  offset,
  matching,
  size,
  onPage,
}: {
  columnName: string;
  /** Where the page starts, counted from the column's newest card. */
  offset: number;
  /** How many of the column's cards there are to show, after the search and the "whose cards" choice. */
  matching: number;
  /** How many cards a page holds. */
  size: number;
  onPage: (offset: number) => void;
}) {
  if (matching <= size) return null;
  const first = offset + 1;
  const last = Math.min(offset + size, matching);
  return (
    <nav aria-label={`Pages of ${columnName}`} className="flex items-center gap-1 px-1 pt-1 text-[12px] text-ink-3">
      <span className="tabular" aria-live="polite">
        {first}–{last} of {matching}
      </span>
      <span className="ml-auto" />
      <Button
        variant="quiet"
        iconOnly
        dense
        aria-label={`Newer cards in ${columnName}`}
        title="Newer cards"
        disabled={offset === 0}
        onClick={() => onPage(Math.max(0, offset - size))}
      >
        <ChevronLeft size={15} aria-hidden />
      </Button>
      <Button
        variant="quiet"
        iconOnly
        dense
        aria-label={`Older cards in ${columnName}`}
        title="Older cards"
        disabled={last >= matching}
        onClick={() => onPage(offset + size)}
      >
        <ChevronRight size={15} aria-hidden />
      </Button>
    </nav>
  );
}
