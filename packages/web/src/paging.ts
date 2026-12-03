/** One page of a longer list, and where it sits in that list. */
export interface Page<T> {
  /** The things on this page. */
  items: T[];
  /** The page shown, counted from 1. */
  page: number;
  /** How many pages there are; 1 when the list is empty. */
  pages: number;
  /** The place in the whole list of this page's first and last thing, counted from 1; 0 when empty. */
  first: number;
  last: number;
  /** How many things the whole list holds. */
  total: number;
}

/**
 * Where one page sits in a list that is not held here, only counted: its
 * number, brought back to the nearest page there is, and the places of its
 * first and last thing. For a list that is read from Catervas a page at a time.
 */
export function pageAt(total: number, page: number, size: number): Omit<Page<never>, "items"> {
  const each = Math.max(1, Math.floor(size));
  const count = Math.max(0, Math.floor(total));
  const pages = Math.max(1, Math.ceil(count / each));
  const at = Math.min(pages, Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1));
  const start = (at - 1) * each;
  return { page: at, pages, first: count === 0 ? 0 : start + 1, last: Math.min(count, start + each), total: count };
}

/**
 * Cuts one page out of a list. A page number past either end is brought back
 * to the nearest page there is, so a list that got shorter never shows an
 * empty page.
 */
export function pageOf<T>(all: T[], page: number, size: number): Page<T> {
  const each = Math.max(1, Math.floor(size));
  const pages = Math.max(1, Math.ceil(all.length / each));
  const wanted = Number.isFinite(page) ? Math.floor(page) : 1;
  const at = Math.min(pages, Math.max(1, wanted));
  const start = (at - 1) * each;
  const items = all.slice(start, start + each);
  return {
    items,
    page: at,
    pages,
    first: items.length === 0 ? 0 : start + 1,
    last: start + items.length,
    total: all.length,
  };
}
