import {
  AlignLeft,
  ArrowDownWideNarrow,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpDown,
  ArrowUpNarrowWide,
  AtSign,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  Grid3x3,
  Hash,
  Link,
  ListChecks,
  ListFilter,
  Maximize2,
  Pencil,
  Plus,
  Search,
  SquareCheck,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { blankTable, coerceValue, displayValue, FIELD_TYPE_LABEL, FILTER_OP_LABEL, FieldType, namesProblem, parseBook, tableId, TABLE_LIMITS, visibleRecords, type CellValue, type Field, type FilterOp, type Table, type TableBook, type TableRecord, webAddress } from "@catervas/core";
import { anchorBelow, FloatingMenu, MenuItem, MenuSeparator, useDismiss } from "./Menu";
import { choicesProblem, pasteInto, removeField, saveField, withCell, type FieldSpec } from "./tableEdit";
import { Button } from "./ui";

/**
 * A workspace's spreadsheet, drawn the way Airtable draws a base: tabs for
 * its tables, a toolbar for the view (hidden fields, filters, sorts, search),
 * and a grid whose columns are typed fields and whose rows are records. It is
 * painted with Catervas's own colours, so choices are grey pills rather than
 * coloured ones: the brand keeps colour for state.
 */

const ROW_HEIGHT = 33;
const HEADER_HEIGHT = 33;
const NUMBER_WIDTH = 66;
const ADD_FIELD_WIDTH = 96;
const OVERSCAN = 8;
const HISTORY_LIMIT = 100;

export const FIELD_ICON: Record<FieldType, LucideIcon> = {
  text: Type,
  longText: AlignLeft,
  number: Hash,
  checkbox: SquareCheck,
  singleSelect: CircleChevronDown,
  multiSelect: ListChecks,
  date: Calendar,
  url: Link,
  email: AtSign,
};

function defaultWidth(field: Field, primary: boolean): number {
  if (primary) return 220;
  if (field.type === "checkbox") return 110;
  if (field.type === "number") return 130;
  if (field.type === "date") return 150;
  if (field.type === "longText") return 240;
  return 180;
}

function widthOf(table: Table, field: Field): number {
  const width = table.view.widths[field.id] ?? defaultWidth(field, field.id === table.fields[0]!.id);
  // On a phone the primary field keeps less of the screen, so other fields can be seen beside it.
  return field.id === table.fields[0]!.id && typeof window !== "undefined" && window.innerWidth < 640 ? Math.min(width, 150) : width;
}

/** Where the cursor is: a record and a field, so that it stays on the same cell when the order changes. */
interface CellAt {
  recordId: string;
  fieldId: string;
}

type Popover =
  | { kind: "field"; fieldId: string | null; insertAt?: number; anchor: HTMLElement }
  | { kind: "fieldMenu"; fieldId: string; anchor: HTMLElement }
  | { kind: "filter" | "sort" | "hide"; anchor: HTMLElement }
  | { kind: "tableMenu"; tableId: string; anchor: HTMLElement }
  | null;

/**
 * The editor. It is built from what the spreadsheet was opened with. A newer
 * version, such as one an agent saved, is taken into the editor that is open,
 * not built anew: until 2026-11-17 the whole grid was rebuilt, which jumped the
 * scroll to the top, cleared the selected cell, threw away a half-typed cell
 * and lost the undo history.
 */
export default function TableEditor({
  content,
  onChange,
  aside,
  name = "Spreadsheet",
}: {
  content: unknown;
  onChange: (read: () => TableBook) => void;
  /** The spreadsheet's name, which a downloaded Excel file is named after. */
  name?: string;
  /** Shown at the end of the row of tabs: who edited it last and whether it is saved. */
  aside?: ReactNode;
}) {
  const initial = useMemo(() => parseBook(content), [content]);
  if (!initial) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-16">
        <p role="alert" className="max-w-md text-center text-[13px] text-ink-2">
          This spreadsheet was saved in an older form, made of lettered cells, which Catervas no longer opens. Nothing has been changed
          in it. Make a new spreadsheet to keep working.
        </p>
      </div>
    );
  }
  return <Base initial={initial} onChange={onChange} aside={aside} name={name} />;
}

function Base({ initial, onChange, aside, name }: { initial: TableBook; onChange: (read: () => TableBook) => void; aside?: ReactNode; name: string }) {
  const [book, setBook] = useState(initial);
  const bookRef = useRef(book);
  // A newer version from outside: shown in place. The person's own undo steps are
  // kept, so Undo can still take back what they did; nothing is reported to be
  // saved, because nothing of theirs changed.
  const taken = useRef(initial);
  useEffect(() => {
    if (initial === taken.current) return;
    taken.current = initial;
    if (initial === bookRef.current) return;
    bookRef.current = initial;
    setBook(initial);
  }, [initial]);
  const past = useRef<TableBook[]>([]);
  const future = useRef<TableBook[]>([]);
  const [tableAt, setTableAt] = useState(initial.tables[0]!.id);
  const report = useRef(onChange);
  report.current = onChange;

  const [refusal, setRefusal] = useState<string | null>(null);

  /**
   * Every change goes through here: it is kept for undo and handed on to be saved.
   * A change that would leave a name Catervas cannot save is not made at all, because
   * from then on nothing in the spreadsheet could be saved.
   */
  const commit = useCallback((next: TableBook) => {
    const problem = namesProblem(next);
    setRefusal(problem);
    if (problem) return;
    past.current = [...past.current.slice(-HISTORY_LIMIT + 1), bookRef.current];
    future.current = [];
    bookRef.current = next;
    setBook(next);
    report.current(() => bookRef.current);
  }, []);

  const travel = useCallback((back: boolean) => {
    const from = back ? past.current : future.current;
    const to = back ? future.current : past.current;
    const next = from.pop();
    if (!next) return;
    to.push(bookRef.current);
    bookRef.current = next;
    setBook(next);
    report.current(() => bookRef.current);
  }, []);

  const table = book.tables.find((each) => each.id === tableAt) ?? book.tables[0]!;

  /**
   * After something is deleted, a notice says what went and offers Undo, which
   * takes back exactly that step. Until 2026-11-17 a field, ticked records or a
   * table went on one click with no such offer.
   */
  const [undoNote, setUndoNote] = useState<string | null>(null);
  useEffect(() => {
    if (undoNote === null) return;
    const gone = setTimeout(() => setUndoNote(null), 10_000);
    return () => clearTimeout(gone);
  }, [undoNote]);

  const changeTable = useCallback(
    (edit: (table: Table) => Table, deleted?: string) => {
      const current = bookRef.current;
      const id = current.tables.some((each) => each.id === tableAt) ? tableAt : current.tables[0]!.id;
      commit({ ...current, tables: current.tables.map((each) => (each.id === id ? edit(each) : each)) });
      setUndoNote(deleted ?? null);
    },
    [commit, tableAt],
  );

  return (
    <div className="catervas-table flex min-h-0 flex-1 flex-col">
      {refusal && (
        <div role="alert" className="flex items-center gap-3 border-b border-line bg-fail-soft px-4 py-2 text-[13px] text-fail-ink md:px-6">
          <span className="min-w-0 flex-1">That change was not made. {refusal}</span>
          <button aria-label="Dismiss" className="flex size-6 items-center justify-center rounded-md hover:bg-hover" onClick={() => setRefusal(null)}>
            <X size={14} aria-hidden />
          </button>
        </div>
      )}
      <TableTabs
        aside={aside}
        book={book}
        current={table.id}
        onPick={setTableAt}
        onAdd={() => {
          const current = bookRef.current;
          if (current.tables.length >= TABLE_LIMITS.tables) return;
          let number = current.tables.length + 1;
          while (current.tables.some((each) => each.name === `Table ${number}`)) number++;
          const added = blankTable(`Table ${number}`);
          commit({ ...current, tables: [...current.tables, added] });
          setTableAt(added.id);
        }}
        onRename={(id, name) =>
          commit({ ...bookRef.current, tables: bookRef.current.tables.map((each) => (each.id === id ? { ...each, name } : each)) })
        }
        onDelete={(id) => {
          const rest = bookRef.current.tables.filter((each) => each.id !== id);
          if (rest.length === 0) return;
          const gone = bookRef.current.tables.find((each) => each.id === id);
          commit({ ...bookRef.current, tables: rest });
          if (id === table.id) setTableAt(rest[0]!.id);
          setUndoNote(`The table "${gone?.name ?? ""}" and its ${gone?.records.length ?? 0} records were deleted.`);
        }}
        onDuplicate={(id) => {
          const source = bookRef.current.tables.find((each) => each.id === id);
          if (!source || bookRef.current.tables.length >= TABLE_LIMITS.tables) return;
          const copy: Table = {
            ...structuredClone(source),
            id: tableId("tbl"),
            name: `${source.name} copy`.slice(0, TABLE_LIMITS.name),
            records: source.records.map((record) => ({ ...record, id: tableId("rec") })),
          };
          commit({ ...bookRef.current, tables: [...bookRef.current.tables, copy] });
          setTableAt(copy.id);
        }}
      />
      {undoNote && (
        <div role="status" className="notice pop-in mx-4 mt-2 flex items-center gap-3 py-1 pr-1 pl-3 text-[13px] md:mx-6">
          <span className="min-w-0 flex-1">{undoNote}</span>
          <Button
            dense
            onClick={() => {
              travel(true);
              setUndoNote(null);
            }}
          >
            Undo
          </Button>
          <button aria-label="Dismiss" className="flex size-6 items-center justify-center rounded-md hover:bg-hover" onClick={() => setUndoNote(null)}>
            <X size={14} aria-hidden />
          </button>
        </div>
      )}
      <Grid
        key={table.id}
        table={table}
        change={changeTable}
        undo={() => travel(true)}
        redo={() => travel(false)}
        download={async () => {
          // The code that makes the file is fetched only when a file is first asked for. What is on the screen goes
          // in, changes not saved yet included.
          const { downloadExcel } = await import("./tableExcel");
          downloadExcel(bookRef.current, name, table.id);
        }}
      />
    </div>
  );
}

// ---- Table tabs ----------------------------------------------------------------

function TableTabs({
  aside,
  book,
  current,
  onPick,
  onAdd,
  onRename,
  onDelete,
  onDuplicate,
}: {
  aside?: ReactNode;
  book: TableBook;
  current: string;
  onPick: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
}) {
  const [menu, setMenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const menuTable = book.tables.find((each) => each.id === menu?.id);
  return (
    <div className="flex h-10 shrink-0 items-end gap-3 border-b border-line bg-sunken pr-4 pl-3 md:pl-4">
    {/* A group of buttons, not a tab list: the row also holds each table's options and "Add table",
        which a tab list may not hold, so screen readers were told of a broken tab list. */}
    <div className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto" role="group" aria-label="Tables">
      {book.tables.map((table) => {
        const active = table.id === current;
        return (
          <div
            key={table.id}
            className={`group/tab relative flex h-8 shrink-0 items-center rounded-t-md border border-b-0 text-[13px] ${
              active ? "border-line bg-canvas font-medium text-ink" : "border-transparent text-ink-2 hover:bg-hover hover:text-ink"
            }`}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenu({ id: table.id, anchor: event.currentTarget });
            }}
          >
            {renaming === table.id ? (
              <NameInput
                initial={table.name}
                label="Table name"
                onDone={(name) => {
                  setRenaming(null);
                  if (name && name !== table.name) onRename(table.id, name);
                }}
              />
            ) : (
              <button
                aria-current={active ? "true" : undefined}
                className="h-full truncate pr-1 pl-3"
                onClick={() => onPick(table.id)}
                onDoubleClick={() => setRenaming(table.id)}
              >
                {table.name}
              </button>
            )}
            <button
              aria-label={`${table.name} options`}
              className={`mr-1 flex size-6 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink ${
                active ? "" : "opacity-0 group-hover/tab:opacity-100 focus-visible:opacity-100"
              }`}
              onClick={(event) => setMenu({ id: table.id, anchor: event.currentTarget })}
            >
              <ChevronDown size={14} aria-hidden />
            </button>
          </div>
        );
      })}
      <button
        className="mb-1 ml-1 flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[13px] text-ink-3 hover:bg-hover hover:text-ink disabled:opacity-50"
        onClick={onAdd}
        disabled={book.tables.length >= TABLE_LIMITS.tables}
      >
        <Plus size={14} aria-hidden />
        Add table
      </button>
    </div>
      {aside && <div className="mb-2.5 flex shrink-0 items-center gap-3 text-[12px] text-ink-3">{aside}</div>}
      {menu && menuTable && (
        <FloatingMenu at={anchorBelow(menu.anchor, 200)} width={200} label={`${menuTable.name} options`} onClose={() => setMenu(null)}>
          <MenuItem
            icon={<Pencil size={14} />}
            onSelect={() => {
              setMenu(null);
              onPick(menuTable.id);
              setRenaming(menuTable.id);
            }}
          >
            Rename table
          </MenuItem>
          <MenuItem
            icon={<Copy size={14} />}
            disabled={book.tables.length >= TABLE_LIMITS.tables}
            onSelect={() => {
              setMenu(null);
              onDuplicate(menuTable.id);
            }}
          >
            Duplicate table
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            icon={<Trash2 size={14} />}
            danger
            disabled={book.tables.length === 1}
            onSelect={() => {
              setMenu(null);
              // No browser question box: the table goes, and a notice offers Undo, like the rest of Catervas.
              onDelete(menuTable.id);
            }}
          >
            Delete table
          </MenuItem>
        </FloatingMenu>
      )}
    </div>
  );
}

function NameInput({ initial, label, onDone }: { initial: string; label: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(initial);
  const done = useRef(false);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  return (
    <input
      autoFocus
      aria-label={label}
      value={value}
      maxLength={TABLE_LIMITS.name}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value.trim() || null)}
      onKeyDown={(event) => {
        if (event.key === "Enter") finish(value.trim() || null);
        if (event.key === "Escape") finish(null);
      }}
      className="bare mx-1 h-6 w-36 rounded-md border border-focus bg-input px-1.5 text-[13px] text-ink outline-none"
    />
  );
}

// ---- The grid -------------------------------------------------------------------

function Grid({
  table,
  change,
  undo,
  redo,
  download,
}: {
  table: Table;
  change: (edit: (table: Table) => Table, deleted?: string) => void;
  undo: () => void;
  redo: () => void;
  /** Download the whole spreadsheet as an Excel file. */
  download: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState<CellAt | null>(null);
  const [editing, setEditing] = useState<{ at: CellAt; seed?: string } | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [popover, setPopover] = useState<Popover>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** Records made here while filtered or sorted stay in view until the page is opened again, as in Airtable. */
  const [kept, setKept] = useState<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ top: 0, height: 600 });

  const fields = useMemo(() => table.fields.filter((field) => !table.view.hidden.includes(field.id)), [table]);
  const records = useMemo(() => {
    const shown = visibleRecords(table, search);
    const ids = new Set(shown.map((record) => record.id));
    // Records kept in view still have to match the search: only the filters let them through.
    const searched = search.trim() === "" ? null : new Set(visibleRecords({ ...table, view: { ...table.view, filters: [], sorts: [] } }, search).map((record) => record.id));
    const extra = kept
      .map((id) => table.records.find((record) => record.id === id))
      .filter((record): record is TableRecord => !!record && !ids.has(record.id) && (searched === null || searched.has(record.id)));
    return extra.length === 0 ? shown : [...shown, ...extra];
  }, [table, search, kept]);
  const primary = table.fields[0]!;
  const widths = fields.map((field) => widthOf(table, field));
  const total = NUMBER_WIDTH + widths.reduce((sum, width) => sum + width, 0) + ADD_FIELD_WIDTH;

  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setProblem(null), 5000);
    return () => clearTimeout(timer);
  }, [problem]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () => setScroll({ top: element.scrollTop, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const first = Math.max(0, Math.floor(scroll.top / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(records.length, Math.ceil((scroll.top + scroll.height) / ROW_HEIGHT) + OVERSCAN);

  const position = (at: CellAt | null) => {
    if (!at) return null;
    const row = records.findIndex((record) => record.id === at.recordId);
    const col = fields.findIndex((field) => field.id === at.fieldId);
    return row < 0 || col < 0 ? null : { row, col };
  };

  /** Keep a cell in view after the keyboard moves to it. */
  const reveal = useCallback(
    (row: number, col: number) => {
      const element = scroller.current;
      if (!element) return;
      const top = HEADER_HEIGHT + row * ROW_HEIGHT;
      if (top < element.scrollTop + HEADER_HEIGHT) element.scrollTop = top - HEADER_HEIGHT;
      else if (top + ROW_HEIGHT > element.scrollTop + element.clientHeight - 40) element.scrollTop = top + ROW_HEIGHT - element.clientHeight + 40;
      if (col === 0) return;
      const left = NUMBER_WIDTH + widths.slice(0, col).reduce((sum, width) => sum + width, 0);
      const stuck = NUMBER_WIDTH + widths[0]!;
      if (left < element.scrollLeft + stuck) element.scrollLeft = left - stuck;
      else if (left + widths[col]! > element.scrollLeft + element.clientWidth) element.scrollLeft = left + widths[col]! - element.clientWidth;
    },
    [widths],
  );

  const moveTo = (row: number, col: number) => {
    if (records.length === 0 || fields.length === 0) return;
    const r = Math.max(0, Math.min(records.length - 1, row));
    const c = Math.max(0, Math.min(fields.length - 1, col));
    setActive({ recordId: records[r]!.id, fieldId: fields[c]!.id });
    reveal(r, c);
  };

  /** Put a value into a cell, as typed or pasted. Says why when it does not fit the field. */
  const writeCell = (recordId: string, fieldId: string, raw: unknown) => {
    const field = table.fields.find((each) => each.id === fieldId);
    if (!field) return;
    const coerced = coerceValue(field, raw, true);
    if (!coerced.ok) {
      setProblem(coerced.reason);
      return;
    }
    change((current) => withCell(current, recordId, coerced.field, coerced.value));
  };

  const addRecord = (cells: Record<string, CellValue> = {}): string => {
    const id = tableId("rec");
    change((current) => ({ ...current, records: [...current.records, { id, cells }] }));
    if (table.view.filters.length > 0 || table.view.sorts.length > 0 || search !== "") setKept((list) => [...list, id]);
    return id;
  };

  const deleteRecords = (ids: string[]) => {
    const gone = new Set(ids);
    change(
      (current) => ({ ...current, records: current.records.filter((record) => !gone.has(record.id)) }),
      ids.length === 1 ? "A record was deleted." : `${ids.length} records were deleted.`,
    );
    setChecked(new Set());
    if (active && gone.has(active.recordId)) setActive(null);
  };

  const copy = async () => {
    const at = position(active);
    if (!at) return;
    const field = fields[at.col]!;
    await navigator.clipboard?.writeText(displayValue(field, records[at.row]!.cells[field.id])).catch(() => undefined);
  };

  /** Paste text copied from a spreadsheet: tabs between cells, lines between rows. Rows are added when it runs past the end. */
  const paste = (text: string) => {
    const at = position(active);
    if (!at) return;
    const result = pasteInto(table, records.map((record) => record.id), fields.map((field) => field.id), at, text);
    change(() => result.table);
    if (result.added.length > 0) setKept((list) => [...list, ...result.added]);
    if (result.problem) setProblem(`Some cells were left as they were: ${result.problem}`);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (editing || expanded || popover) return;
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redo();
      return;
    }
    const at = position(active);
    if (!at) {
      if (["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Tab", "Enter"].includes(event.key)) {
        event.preventDefault();
        moveTo(0, 0);
      }
      return;
    }
    const field = fields[at.col]!;
    const record = records[at.row]!;
    if (mod && event.key.toLowerCase() === "c") {
      event.preventDefault();
      void copy();
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveTo(mod ? records.length - 1 : at.row + 1, at.col);
        return;
      case "ArrowUp":
        event.preventDefault();
        moveTo(mod ? 0 : at.row - 1, at.col);
        return;
      case "ArrowRight":
        event.preventDefault();
        moveTo(at.row, mod ? fields.length - 1 : at.col + 1);
        return;
      case "ArrowLeft":
        event.preventDefault();
        moveTo(at.row, mod ? 0 : at.col - 1);
        return;
      case "Tab":
        event.preventDefault();
        moveTo(at.row, at.col + (event.shiftKey ? -1 : 1));
        return;
      case "Home":
        event.preventDefault();
        moveTo(at.row, 0);
        return;
      case "End":
        event.preventDefault();
        moveTo(at.row, fields.length - 1);
        return;
      case "Escape":
        setActive(null);
        return;
      case "Enter":
        event.preventDefault();
        if (event.shiftKey) {
          setExpanded(record.id);
          return;
        }
        if (field.type === "checkbox") writeCell(record.id, field.id, record.cells[field.id] !== true);
        else setEditing({ at: { recordId: record.id, fieldId: field.id } });
        return;
      case " ":
        if (event.shiftKey) {
          event.preventDefault();
          setExpanded(record.id);
          return;
        }
        if (field.type === "checkbox") {
          event.preventDefault();
          writeCell(record.id, field.id, record.cells[field.id] !== true);
          return;
        }
        break;
      case "Delete":
      case "Backspace":
        event.preventDefault();
        writeCell(record.id, field.id, null);
        return;
    }
    // Typing a letter starts editing the cell with that letter, as in a spreadsheet.
    if (event.key.length === 1 && !mod && !event.altKey && field.type !== "checkbox") {
      event.preventDefault();
      setEditing({ at: { recordId: record.id, fieldId: field.id }, seed: event.key });
    }
  };

  const finishEdit = (move?: "down" | "right" | "left") => {
    const at = editing ? position(editing.at) : null;
    setEditing(null);
    gridRef.current?.focus({ preventScroll: true });
    if (!at || !move) return;
    if (move === "down") moveTo(at.row + 1, at.col);
    if (move === "right") moveTo(at.row, at.col + 1);
    if (move === "left") moveTo(at.row, at.col - 1);
  };

  const activeAt = position(active);
  /** Close a panel or menu and give the keyboard back to the grid, so the arrow keys work at once. */
  const closePopover = () => {
    setPopover(null);
    setTimeout(() => gridRef.current?.focus({ preventScroll: true }), 0);
  };
  const sortCount = table.view.sorts.length;
  const filterCount = table.view.filters.length;
  const hiddenCount = table.view.hidden.length;
  const expandedIndex = expanded ? table.records.findIndex((record) => record.id === expanded) : -1;
  const visibleIndex = expanded ? records.findIndex((record) => record.id === expanded) : -1;

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f" && !editing) {
          event.preventDefault();
          setSearching(true);
        }
      }}
    >
      {/* The view's toolbar */}
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-2 md:px-3">
        <span className="mr-1 flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-ink">
          <Grid3x3 size={15} aria-hidden className="text-ink-3" />
          Grid view
        </span>
        <span aria-hidden className="mx-1 h-4 border-l border-line-mid max-sm:hidden" />
        {checked.size > 0 ? (
          <>
            <span className="px-2 text-[13px] text-ink-2">
              {checked.size} {checked.size === 1 ? "record" : "records"} selected
            </span>
            <ToolButton icon={Trash2} label="Delete" onClick={() => deleteRecords([...checked])} />
            <ToolButton icon={X} label="Clear selection" onClick={() => setChecked(new Set())} />
          </>
        ) : (
          <>
            <ToolButton
              icon={EyeOff}
              label={hiddenCount > 0 ? `${hiddenCount} hidden ${hiddenCount === 1 ? "field" : "fields"}` : "Hide fields"}
              on={hiddenCount > 0}
              onClick={(anchor) => setPopover({ kind: "hide", anchor })}
            />
            <ToolButton
              icon={ListFilter}
              label={filterCount > 0 ? `Filtered by ${filterCount} ${filterCount === 1 ? "field" : "fields"}` : "Filter"}
              on={filterCount > 0}
              onClick={(anchor) => setPopover({ kind: "filter", anchor })}
            />
            <ToolButton
              icon={ArrowUpDown}
              label={sortCount > 0 ? `Sorted by ${sortCount} ${sortCount === 1 ? "field" : "fields"}` : "Sort"}
              on={sortCount > 0}
              onClick={(anchor) => setPopover({ kind: "sort", anchor })}
            />
          </>
        )}
        <div className="ml-auto flex items-center gap-1">
          <ToolButton
            icon={Download}
            label="Download as Excel"
            onClick={() => {
              setProblem(null);
              download().catch((failure: unknown) => setProblem(`The Excel file could not be made. ${(failure as Error).message}`));
            }}
          />
          {searching ? (
            <div className="flex h-7 items-center gap-1 rounded-md border border-line-mid bg-input pr-1 pl-2">
              <Search size={14} aria-hidden className="text-ink-3" />
              <input
                autoFocus
                aria-label="Search this table"
                placeholder="Find in table"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setSearch("");
                    setSearching(false);
                    gridRef.current?.focus();
                  }
                }}
                className="bare w-32 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3 sm:w-44"
              />
              <button
                aria-label="Close search"
                className="flex size-5 items-center justify-center rounded-md text-ink-3 hover:text-ink"
                onClick={() => {
                  setSearch("");
                  setSearching(false);
                }}
              >
                <X size={13} aria-hidden />
              </button>
            </div>
          ) : (
            <button
              aria-label="Search this table"
              title="Search (Ctrl+F)"
              className="flex size-8 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink"
              onClick={() => setSearching(true)}
            >
              <Search size={15} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {problem && (
        <div role="alert" className="flex items-center gap-2 border-b border-line bg-fail-soft px-4 py-1.5 text-[13px] text-fail-ink">
          <span className="min-w-0 flex-1">{problem}</span>
          <button aria-label="Dismiss" className="flex size-6 items-center justify-center rounded-md hover:bg-hover" onClick={() => setProblem(null)}>
            <X size={13} aria-hidden />
          </button>
        </div>
      )}

      {/* The grid */}
      <div
        ref={scroller}
        className="relative min-h-0 flex-1 overflow-auto bg-canvas"
        onScroll={(event) => setScroll({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight })}
      >
        <div
          ref={gridRef}
          role="grid"
          aria-label={table.name}
          aria-rowcount={records.length + 1}
          aria-colcount={fields.length + 1}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            if (editing || !activeAt) return;
            event.preventDefault();
            paste(event.clipboardData.getData("text/plain"));
          }}
          className="bare relative outline-none"
          style={{ width: total, minWidth: "100%", height: HEADER_HEIGHT + (records.length + 1) * ROW_HEIGHT + 48 }}
        >
          {/* Field headers */}
          <div role="row" aria-rowindex={1} className="sticky top-0 z-20 flex border-b border-line-mid bg-panel" style={{ height: HEADER_HEIGHT, width: total }}>
            <div role="columnheader" aria-label="Select" className="sticky left-0 z-10 flex shrink-0 items-center justify-center border-r border-line bg-panel" style={{ width: NUMBER_WIDTH }}>
              <RowCheck
                label="Select every record shown"
                checked={records.length > 0 && records.every((record) => checked.has(record.id))}
                onChange={(on) => setChecked(on ? new Set(records.map((record) => record.id)) : new Set())}
                always
              />
            </div>
            {fields.map((field, index) => (
              <FieldHeader
                key={field.id}
                field={field}
                width={widths[index]!}
                primary={field.id === primary.id}
                sorted={table.view.sorts.find((rule) => rule.fieldId === field.id)?.direction}
                filtered={table.view.filters.some((rule) => rule.fieldId === field.id)}
                onMenu={(anchor) => setPopover({ kind: "fieldMenu", fieldId: field.id, anchor })}
                onEdit={(anchor) => setPopover({ kind: "field", fieldId: field.id, anchor })}
                onResize={(width) => change((current) => ({ ...current, view: { ...current.view, widths: { ...current.view.widths, [field.id]: width } } }))}
              />
            ))}
            <div role="columnheader" aria-label="Add a field" className="flex shrink-0">
              <button
                aria-label="Add a field"
                title="Add a field"
                className="flex shrink-0 items-center justify-center border-r border-line text-ink-3 hover:bg-hover hover:text-ink disabled:opacity-50"
                style={{ width: ADD_FIELD_WIDTH }}
                disabled={table.fields.length >= TABLE_LIMITS.fields}
                onClick={(event) => setPopover({ kind: "field", fieldId: null, anchor: event.currentTarget })}
              >
                <Plus size={16} aria-hidden />
              </button>
            </div>
          </div>

          {/* Records, only those in view are drawn */}
          <div style={{ height: first * ROW_HEIGHT }} aria-hidden />
          {records.slice(first, last).map((record, offset) => {
            const row = first + offset;
            return (
              <RecordRow
                key={record.id}
                table={table}
                record={record}
                row={row}
                fields={fields}
                widths={widths}
                total={total}
                checked={checked.has(record.id)}
                activeFieldId={active?.recordId === record.id ? active.fieldId : null}
                editing={editing?.at.recordId === record.id ? editing : null}
                onCheck={(on) =>
                  setChecked((set) => {
                    const next = new Set(set);
                    if (on) next.add(record.id);
                    else next.delete(record.id);
                    return next;
                  })
                }
                onExpand={() => setExpanded(record.id)}
                onPick={(fieldId) => {
                  setActive({ recordId: record.id, fieldId });
                  gridRef.current?.focus({ preventScroll: true });
                }}
                onEdit={(fieldId) => {
                  setActive({ recordId: record.id, fieldId });
                  setEditing({ at: { recordId: record.id, fieldId } });
                }}
                onWrite={(fieldId, raw) => writeCell(record.id, fieldId, raw)}
                onFinish={finishEdit}
              />
            );
          })}
          <div style={{ height: Math.max(0, records.length - last) * ROW_HEIGHT }} aria-hidden />

          {/* The row that adds a record */}
          <div role="row" className="flex border-b border-line" style={{ height: ROW_HEIGHT, width: total }}>
            <div role="gridcell" className="contents">
            <button
              className="sticky left-0 z-10 flex items-center gap-2 bg-canvas pl-5 text-[13px] text-ink-3 hover:bg-hover hover:text-ink disabled:opacity-50"
              style={{ width: NUMBER_WIDTH + widths[0]! }}
              disabled={table.records.length >= TABLE_LIMITS.records}
              onClick={() => {
                const id = addRecord();
                setActive({ recordId: id, fieldId: fields[0]?.id ?? primary.id });
                setEditing({ at: { recordId: id, fieldId: fields[0]?.id ?? primary.id } });
                requestAnimationFrame(() => {
                  const element = scroller.current;
                  if (element) element.scrollTop = element.scrollHeight;
                });
              }}
            >
              <Plus size={15} aria-hidden />
              Add record
            </button>
            </div>
          </div>
        </div>

        {records.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-28 text-center text-[13px] text-ink-3">
            {table.records.length === 0 ? "No records yet." : "No records match the filters or search."}
          </div>
        )}
      </div>

      {/* The count of records, as at the foot of an Airtable grid */}
      <div className="flex h-8 shrink-0 items-center border-t border-line bg-panel px-4 text-[12px] text-ink-3">
        <span className="tabular">
          {records.length === table.records.length
            ? `${table.records.length} ${table.records.length === 1 ? "record" : "records"}`
            : `${records.length} of ${table.records.length} records`}
        </span>
        <span className="ml-auto hidden md:inline">Shift+Space opens a record · Ctrl+Z undoes</span>
      </div>

      {popover?.kind === "field" && (
        <FieldEditor
          table={table}
          fieldId={popover.fieldId}
          anchor={popover.anchor}
          onClose={closePopover}
          onSave={(spec) => {
            closePopover();
            change((current) => saveField(current, popover.fieldId, spec, popover.insertAt));
          }}
        />
      )}
      {popover?.kind === "fieldMenu" && (
        <FieldMenu
          table={table}
          fieldId={popover.fieldId}
          anchor={popover.anchor}
          onClose={closePopover}
          onEdit={() => setPopover({ kind: "field", fieldId: popover.fieldId, anchor: popover.anchor })}
          onInsert={(side) => {
            const at = table.fields.findIndex((field) => field.id === popover.fieldId) + (side === "right" ? 1 : 0);
            setPopover({ kind: "field", fieldId: null, insertAt: Math.max(1, at), anchor: popover.anchor });
          }}
          change={change}
        />
      )}
      {popover?.kind === "hide" && <HidePanel table={table} anchor={popover.anchor} onClose={closePopover} change={change} />}
      {popover?.kind === "filter" && <FilterPanel table={table} anchor={popover.anchor} onClose={closePopover} change={change} />}
      {popover?.kind === "sort" && <SortPanel table={table} anchor={popover.anchor} onClose={closePopover} change={change} />}

      {expanded && expandedIndex >= 0 && (
        <RecordPanel
          table={table}
          record={table.records[expandedIndex]!}
          position={visibleIndex >= 0 ? `${visibleIndex + 1} of ${records.length}` : null}
          onPrevious={visibleIndex > 0 ? () => setExpanded(records[visibleIndex - 1]!.id) : undefined}
          onNext={visibleIndex >= 0 && visibleIndex < records.length - 1 ? () => setExpanded(records[visibleIndex + 1]!.id) : undefined}
          onWrite={(fieldId, raw) => writeCell(expanded, fieldId, raw)}
          onDelete={() => {
            deleteRecords([expanded]);
            setExpanded(null);
          }}
          onClose={() => {
            setExpanded(null);
            gridRef.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}

function ToolButton({ icon: Icon, label, on = false, onClick }: { icon: LucideIcon; label: string; on?: boolean; onClick: (anchor: HTMLElement) => void }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] transition-colors ${
        on ? "bg-active text-ink" : "text-ink-2 hover:bg-hover hover:text-ink"
      }`}
      onClick={(event) => onClick(event.currentTarget)}
    >
      <Icon size={15} aria-hidden className={on ? "text-ink" : "text-ink-3"} />
      <span className="max-sm:hidden">{label}</span>
    </button>
  );
}

function RowCheck({ label, checked, onChange, always = false }: { label: string; checked: boolean; onChange: (on: boolean) => void; always?: boolean }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      onClick={(event) => event.stopPropagation()}
      className={`size-3.5 cursor-pointer accent-[var(--color-ink-2)] ${always || checked ? "" : "opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100"}`}
    />
  );
}

function FieldHeader({
  field,
  width,
  primary,
  sorted,
  filtered,
  onMenu,
  onEdit,
  onResize,
}: {
  field: Field;
  width: number;
  primary: boolean;
  sorted?: "asc" | "desc";
  filtered: boolean;
  onMenu: (anchor: HTMLElement) => void;
  onEdit: (anchor: HTMLElement) => void;
  onResize: (width: number) => void;
}) {
  const Icon = FIELD_ICON[field.type];
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const shown = dragWidth ?? width;
  return (
    <div
      role="columnheader"
      className={`group/head relative flex shrink-0 items-center gap-1.5 border-r border-line pr-1 pl-2.5 text-[13px] font-medium text-ink-2 ${
        primary ? "sticky z-10 bg-panel" : ""
      } ${filtered || sorted ? "bg-active" : ""}`}
      style={{ width: shown, ...(primary ? { left: NUMBER_WIDTH } : {}) }}
      onDoubleClick={(event) => onEdit(event.currentTarget)}
      onContextMenu={(event) => {
        event.preventDefault();
        onMenu(event.currentTarget);
      }}
    >
      <Icon size={14} aria-hidden className="shrink-0 text-ink-3" />
      <span className="min-w-0 flex-1 truncate" title={`${field.name} · ${FIELD_TYPE_LABEL[field.type]}`}>
        {field.name}
      </span>
      {sorted && (sorted === "asc" ? <ArrowUpNarrowWide size={13} aria-label="Sorted A to Z" className="text-ink-3" /> : <ArrowDownWideNarrow size={13} aria-label="Sorted Z to A" className="text-ink-3" />)}
      {filtered && <ListFilter size={13} aria-label="Filtered" className="text-ink-3" />}
      <button
        aria-label={`${field.name} field options`}
        className="absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded-md bg-panel text-ink-3 opacity-0 shadow-[-8px_0_8px_var(--color-panel)] group-hover/head:opacity-100 hover:bg-raised hover:text-ink focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
        onClick={(event) => onMenu(event.currentTarget)}
      >
        <ChevronDown size={14} aria-hidden />
      </button>
      <div
        aria-hidden
        className="absolute top-0 -right-[3px] z-10 h-full w-[6px] cursor-col-resize hover:bg-line-strong/40"
        onPointerDown={(event) => {
          event.preventDefault();
          const startX = event.clientX;
          const startWidth = width;
          const target = event.currentTarget;
          target.setPointerCapture(event.pointerId);
          let latest = startWidth;
          const move = (moved: PointerEvent) => {
            latest = Math.max(80, Math.min(800, startWidth + moved.clientX - startX));
            setDragWidth(latest);
          };
          const up = () => {
            target.removeEventListener("pointermove", move);
            target.removeEventListener("pointerup", up);
            setDragWidth(null);
            if (latest !== startWidth) onResize(Math.round(latest));
          };
          target.addEventListener("pointermove", move);
          target.addEventListener("pointerup", up);
        }}
      />
    </div>
  );
}

// ---- One record ------------------------------------------------------------------

function RecordRow({
  table,
  record,
  row,
  fields,
  widths,
  total,
  checked,
  activeFieldId,
  editing,
  onCheck,
  onExpand,
  onPick,
  onEdit,
  onWrite,
  onFinish,
}: {
  table: Table;
  record: TableRecord;
  row: number;
  fields: Field[];
  widths: number[];
  total: number;
  checked: boolean;
  activeFieldId: string | null;
  editing: { at: CellAt; seed?: string } | null;
  onCheck: (on: boolean) => void;
  onExpand: () => void;
  onPick: (fieldId: string) => void;
  onEdit: (fieldId: string) => void;
  onWrite: (fieldId: string, raw: unknown) => void;
  onFinish: (move?: "down" | "right" | "left") => void;
}) {
  const primaryId = table.fields[0]!.id;
  const selected = checked || activeFieldId !== null;
  const tone = checked ? "bg-active" : selected ? "bg-hover" : "bg-canvas";
  return (
    <div
      role="row"
      aria-rowindex={row + 2}
      aria-selected={checked}
      className={`group/row flex border-b border-line ${tone} hover:bg-hover`}
      style={{ height: ROW_HEIGHT, width: total }}
    >
      <div
        role="rowheader"
        className={`sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-line pr-1 pl-2 text-[12px] text-ink-3 ${checked ? "bg-active" : "bg-canvas group-hover/row:bg-[color-mix(in_srgb,var(--color-canvas),var(--color-ink)_5%)]"}`}
        style={{ width: NUMBER_WIDTH }}
      >
        <span className={`tabular w-6 text-right ${checked ? "hidden" : "group-hover/row:hidden [@media(hover:none)]:hidden"}`}>{row + 1}</span>
        <span className={`${checked ? "flex" : "hidden group-hover/row:flex [@media(hover:none)]:flex"} w-6 justify-end`}>
          <RowCheck label={`Select record ${row + 1}`} checked={checked} onChange={onCheck} always />
        </span>
        <button
          aria-label={`Open record ${row + 1}`}
          title="Open record (Shift+Space)"
          className="ml-auto flex size-6 items-center justify-center rounded-md text-ink-3 opacity-0 group-hover/row:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          onClick={onExpand}
        >
          <Maximize2 size={12} aria-hidden />
        </button>
      </div>
      {fields.map((field, index) => {
        const isActive = activeFieldId === field.id;
        const isEditing = editing?.at.fieldId === field.id;
        const primary = field.id === primaryId;
        return (
          <div
            key={field.id}
            role="gridcell"
            aria-colindex={index + 2}
            aria-selected={isActive}
            className={`relative flex shrink-0 items-center border-r border-line text-[13px] text-ink ${primary ? `sticky z-[5] ${checked ? "bg-active" : "bg-canvas group-hover/row:bg-[color-mix(in_srgb,var(--color-canvas),var(--color-ink)_5%)]"} font-medium` : ""} ${
              isActive ? "z-[6] outline-2 -outline-offset-2 outline-focus" : ""
            }`}
            style={{ width: widths[index], ...(primary ? { left: NUMBER_WIDTH } : {}) }}
            onMouseDown={() => {
              if (!isEditing) onPick(field.id);
            }}
            onDoubleClick={() => {
              if (field.type !== "checkbox") onEdit(field.id);
            }}
          >
            {isEditing ? (
              <CellEditor
                field={field}
                value={record.cells[field.id]}
                seed={editing!.seed}
                onCommit={(raw, move) => {
                  onWrite(field.id, raw);
                  onFinish(move);
                }}
                onCancel={() => onFinish()}
              />
            ) : (
              <CellView field={field} value={record.cells[field.id]} onToggle={() => onWrite(field.id, record.cells[field.id] !== true)} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function ChoicePill({ name }: { name: string }) {
  return (
    <span className="inline-flex h-[22px] max-w-full shrink-0 items-center truncate rounded-full border border-line-mid bg-active px-2 text-[12px] leading-none text-ink">
      {name}
    </span>
  );
}

function CellView({ field, value, onToggle }: { field: Field; value: CellValue | undefined; onToggle: () => void }) {
  switch (field.type) {
    case "checkbox":
      return (
        <div className="flex w-full justify-center">
          <button
            role="checkbox"
            aria-checked={value === true}
            aria-label={field.name}
            tabIndex={-1}
            className={`flex size-[18px] items-center justify-center rounded-[4px] border transition-colors ${
              value === true ? "border-ink-2 bg-ink-2 text-canvas" : "border-line-mid bg-transparent text-transparent group-hover/row:border-line-strong hover:!border-ink-2"
            }`}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={onToggle}
          >
            <Check size={13} strokeWidth={3} aria-hidden />
          </button>
        </div>
      );
    case "singleSelect":
    case "multiSelect": {
      const ids = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
      const names = ids.map((id) => field.choices?.find((choice) => choice.id === id)?.name).filter((name): name is string => !!name);
      return (
        <div className="flex min-w-0 flex-1 gap-1 overflow-hidden px-2 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)]">
          {names.map((name) => (
            <ChoicePill key={name} name={name} />
          ))}
        </div>
      );
    }
    case "number":
      return <span className="tabular block w-full truncate px-2.5 text-right">{displayValue(field, value)}</span>;
    case "url": {
      const text = displayValue(field, value);
      return (
        <span className="block w-full truncate px-2.5">
          {text && (
            webAddress(text) ? (
            <a
              href={webAddress(text)!}
              target="_blank"
              rel="noreferrer noopener"
              className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
              onMouseDown={(event) => event.stopPropagation()}
            >
              {text}
            </a>
            ) : (
              // Something that is not a web address is shown as words, never as a link.
              text
            )
          )}
        </span>
      );
    }
    case "date": {
      const text = typeof value === "string" ? value : "";
      const date = text ? new Date(`${text}T00:00:00`) : null;
      return (
        <span className="tabular block w-full truncate px-2.5">
          {date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : text}
        </span>
      );
    }
    default:
      return <span className="block w-full truncate px-2.5">{displayValue(field, value).replace(/\n/g, " ")}</span>;
  }
}

function CellEditor({
  field,
  value,
  seed,
  onCommit,
  onCancel,
}: {
  field: Field;
  value: CellValue | undefined;
  seed?: string;
  onCommit: (raw: unknown, move?: "down" | "right" | "left") => void;
  onCancel: () => void;
}) {
  if (field.type === "singleSelect" || field.type === "multiSelect") {
    return <ChoiceEditor field={field} value={value} seed={seed} onCommit={onCommit} onCancel={onCancel} />;
  }
  if (field.type === "longText") return <LongTextEditor value={displayValue(field, value)} seed={seed} onCommit={onCommit} onCancel={onCancel} />;
  return <LineEditor field={field} value={value} seed={seed} onCommit={onCommit} onCancel={onCancel} />;
}

function LineEditor({
  field,
  value,
  seed,
  onCommit,
  onCancel,
}: {
  field: Field;
  value: CellValue | undefined;
  seed?: string;
  onCommit: (raw: unknown, move?: "down" | "right" | "left") => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(seed ?? (field.type === "number" && typeof value === "number" ? String(value) : displayValue(field, value)));
  const done = useRef(false);
  const finish = (move?: "down" | "right" | "left") => {
    if (done.current) return;
    done.current = true;
    onCommit(text, move);
  };
  return (
    <input
      autoFocus
      aria-label={field.name}
      type={field.type === "date" ? "date" : "text"}
      inputMode={field.type === "number" ? "decimal" : field.type === "email" ? "email" : field.type === "url" ? "url" : undefined}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onFocus={(event) => {
        if (seed !== undefined && event.currentTarget.type === "text") {
          const end = event.currentTarget.value.length;
          event.currentTarget.setSelectionRange(end, end);
        }
      }}
      onBlur={() => finish()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finish("down");
        } else if (event.key === "Tab") {
          event.preventDefault();
          finish(event.shiftKey ? "left" : "right");
        } else if (event.key === "Escape") {
          event.preventDefault();
          done.current = true;
          onCancel();
        }
        event.stopPropagation();
      }}
      className={`bare h-full w-full bg-raised px-2.5 text-[13px] text-ink outline-none ${field.type === "number" ? "text-right tabular" : ""} [color-scheme:inherit]`}
    />
  );
}

/** Long text grows into a box below the cell, as in Airtable, so a paragraph has room. */
function LongTextEditor({
  value,
  seed,
  onCommit,
  onCancel,
}: {
  value: string;
  seed?: string;
  onCommit: (raw: unknown) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(seed ?? value);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onCommit(text);
  };
  return (
    <textarea
      autoFocus
      aria-label="Long text"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onFocus={(event) => {
        const end = event.currentTarget.value.length;
        event.currentTarget.setSelectionRange(end, end);
      }}
      onBlur={finish}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          done.current = true;
          onCancel();
        } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          finish();
        }
      }}
      className="bare absolute top-0 left-0 z-30 min-h-[132px] w-[max(100%,320px)] resize-y rounded-b-md border-2 border-focus bg-raised p-2.5 text-[13px] leading-relaxed text-ink shadow-[var(--shadow-pop)] outline-none"
    />
  );
}

/** Picking choices: a list to search, with a way to make a new choice from what was typed. */
function ChoiceEditor({
  field,
  value,
  seed,
  onCommit,
  onCancel,
}: {
  field: Field;
  value: CellValue | undefined;
  seed?: string;
  onCommit: (raw: unknown, move?: "down" | "right" | "left") => void;
  onCancel: () => void;
}) {
  const multi = field.type === "multiSelect";
  const initialIds = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const [picked, setPicked] = useState<string[]>(initialIds.map((id) => field.choices?.find((choice) => choice.id === id)?.name).filter((name): name is string => !!name));
  const [query, setQuery] = useState(seed ?? "");
  const [highlight, setHighlight] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const choices = field.choices ?? [];
  const shown = choices.filter((choice) => choice.name.toLowerCase().includes(query.trim().toLowerCase()));
  const canCreate = query.trim() !== "" && !choices.some((choice) => choice.name.toLowerCase() === query.trim().toLowerCase());
  const options = [...shown.map((choice) => choice.name), ...(canCreate ? [query.trim()] : [])];

  const finish = (names: string[], move?: "down" | "right" | "left") => {
    if (done.current) return;
    done.current = true;
    onCommit(multi ? names : (names[0] ?? null), move);
  };
  useDismiss(true, () => finish(picked), [box]);

  const choose = (name: string) => {
    if (!multi) {
      finish([name], "down");
      return;
    }
    setPicked((list) => (list.includes(name) ? list.filter((each) => each !== name) : [...list, name]));
    setQuery("");
  };

  return (
    <div ref={box} className="absolute top-0 left-0 z-30 w-[max(100%,260px)] rounded-md border border-line-mid bg-raised shadow-[var(--shadow-pop)]">
      <div className="flex min-h-[33px] flex-wrap items-center gap-1 border-b border-line px-2 py-1.5">
        {picked.map((name) => (
          <span key={name} className="inline-flex h-[22px] items-center gap-0.5 rounded-full border border-line-mid bg-active pr-0.5 pl-2 text-[12px] text-ink">
            {name}
            <button aria-label={`Remove ${name}`} className="flex size-4 items-center justify-center rounded-full text-ink-3 hover:text-ink" onClick={() => setPicked((list) => list.filter((each) => each !== name))}>
              <X size={11} aria-hidden />
            </button>
          </span>
        ))}
        <input
          autoFocus
          aria-label={`Find or add a choice for ${field.name}`}
          placeholder={picked.length === 0 ? "Find or add a choice" : ""}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlight(0);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setHighlight((index) => Math.min(options.length - 1, index + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setHighlight((index) => Math.max(0, index - 1));
            } else if (event.key === "Enter") {
              event.preventDefault();
              const option = options[highlight];
              if (option !== undefined) choose(option);
              else finish(picked, "down");
            } else if (event.key === "Escape") {
              event.preventDefault();
              if (multi) finish(picked);
              else {
                done.current = true;
                onCancel();
              }
            } else if (event.key === "Backspace" && query === "" && multi && picked.length > 0) {
              setPicked((list) => list.slice(0, -1));
            } else if (event.key === "Tab") {
              event.preventDefault();
              finish(picked, event.shiftKey ? "left" : "right");
            }
          }}
          className="bare h-6 min-w-[80px] flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
        />
      </div>
      <div role="listbox" aria-label="Choices" aria-multiselectable={multi} className="max-h-56 overflow-y-auto p-1">
        {!multi && picked.length > 0 && (
          <button className="flex h-8 w-full items-center rounded-md px-2 text-left text-[13px] text-ink-3 hover:bg-hover" onClick={() => finish([], "down")}>
            Clear
          </button>
        )}
        {options.map((name, index) => {
          const isNew = canCreate && index === options.length - 1;
          const on = picked.includes(name);
          return (
            <button
              key={`${name}-${isNew}`}
              role="option"
              aria-selected={on}
              className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] ${index === highlight ? "bg-hover" : ""}`}
              onMouseEnter={() => setHighlight(index)}
              onClick={() => choose(name)}
            >
              {isNew ? (
                <>
                  <Plus size={14} aria-hidden className="text-ink-3" />
                  <span className="text-ink-2">Add</span>
                  <ChoicePill name={name} />
                </>
              ) : (
                <>
                  <ChoicePill name={name} />
                  {on && <Check size={14} aria-hidden className="ml-auto text-ink-2" />}
                </>
              )}
            </button>
          );
        })}
        {options.length === 0 && <p className="px-2 py-2 text-[13px] text-ink-3">Type to add the first choice.</p>}
      </div>
      {multi && (
        <div className="flex justify-end border-t border-line p-1.5">
          <Button dense variant="primary" onClick={() => finish(picked, "down")}>
            Done
          </Button>
        </div>
      )}
    </div>
  );
}

// ---- Fields -------------------------------------------------------------------------

/** A panel that floats under the button that opened it. */
function Panel({ anchor, width, label, onClose, children }: { anchor: HTMLElement; width: number; label: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useDismiss(true, onClose, [panel]);
  const at = anchorBelow(anchor, Math.min(width, window.innerWidth - 16));
  const style: CSSProperties = { top: Math.min(at.top, window.innerHeight - 120), left: at.left, width: Math.min(width, window.innerWidth - 16) };
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("input, select, button")?.focus();
  }, []);
  return createPortal(
    <div ref={panel} role="dialog" aria-label={label} className="catervas-pop fixed z-50 max-h-[70vh] overflow-y-auto rounded-lg border border-line-mid bg-raised p-3 shadow-[var(--shadow-pop)]" style={style}>
      {children}
    </div>,
    document.body,
  );
}

const SELECT = "h-8 rounded-md border border-line-mid bg-input px-2 text-[13px] text-ink outline-none focus:border-focus";
const INPUT = "h-8 w-full rounded-md border border-line-mid bg-input px-2.5 text-[13px] text-ink outline-none placeholder:text-ink-3 focus:border-focus";

function FieldEditor({
  table,
  fieldId,
  anchor,
  onClose,
  onSave,
}: {
  table: Table;
  fieldId: string | null;
  anchor: HTMLElement;
  onClose: () => void;
  onSave: (spec: FieldSpec) => void;
}) {
  const existing = fieldId ? table.fields.find((field) => field.id === fieldId) : undefined;
  const isPrimary = fieldId === table.fields[0]!.id;
  const [name, setName] = useState(() => {
    if (existing) return existing.name;
    let number = table.fields.length + 1;
    while (table.fields.some((field) => field.name === `Field ${number}`)) number++;
    return `Field ${number}`;
  });
  const [type, setType] = useState<FieldType>(existing?.type ?? "text");
  const [choices, setChoices] = useState(existing?.choices ?? []);
  const [newChoice, setNewChoice] = useState("");
  const clash = table.fields.some((field) => field.id !== fieldId && field.name.trim().toLowerCase() === name.trim().toLowerCase());
  const selects = type === "singleSelect" || type === "multiSelect";
  // A choice typed into "Add a choice" but not yet added counts too, so that Save does not drop it.
  const waiting = newChoice.trim();
  const listed = waiting && !choices.some((choice) => choice.name.trim().toLowerCase() === waiting.toLowerCase()) ? [...choices, { id: "", name: waiting }] : choices;
  const choiceTrouble = selects ? choicesProblem(listed) : null;
  const valid = name.trim() !== "" && !clash && choiceTrouble === null;
  const addChoice = () => {
    const wanted = newChoice.trim();
    if (!wanted || choices.some((choice) => choice.name.trim().toLowerCase() === wanted.toLowerCase())) return;
    setChoices([...choices, { id: tableId("cho"), name: wanted }]);
    setNewChoice("");
  };
  const save = () =>
    valid &&
    onSave({
      name: name.trim(),
      type,
      choices: listed.map((choice) => ({ id: choice.id || tableId("cho"), name: choice.name.trim() })),
    });
  return (
    <Panel anchor={anchor} width={320} label={existing ? `Edit the field ${existing.name}` : "Add a field"} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="flex flex-col gap-3"
      >
        <label className="flex flex-col gap-1 text-[12px] text-ink-3">
          Field name
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={TABLE_LIMITS.name} className={INPUT} onFocus={(event) => event.currentTarget.select()} />
          {clash && <span className="text-fail-ink">Another field already has that name.</span>}
        </label>
        <div className="flex flex-col gap-1 text-[12px] text-ink-3">
          <span id="field-type-label">Field type</span>
          <div role="radiogroup" aria-labelledby="field-type-label" className="grid grid-cols-2 gap-1">
            {/* The first field names each record, so it cannot be a checkbox, which holds no name. */}
            {FieldType.options.filter((option) => !(isPrimary && option === "checkbox")).map((option) => {
              const Icon = FIELD_ICON[option];
              const on = option === type;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`flex h-8 items-center gap-2 rounded-md px-2 text-left text-[13px] ${on ? "bg-active text-ink ring-1 ring-line-strong" : "text-ink-2 hover:bg-hover hover:text-ink"}`}
                  onClick={() => setType(option)}
                >
                  <Icon size={14} aria-hidden className="shrink-0 text-ink-3" />
                  <span className="truncate">{FIELD_TYPE_LABEL[option]}</span>
                </button>
              );
            })}
          </div>
          {existing && existing.type !== type && (
            <span className="text-ink-3">Each record's value is carried over to the new type where it fits; values that do not fit are emptied. Undo brings them back.</span>
          )}
          {isPrimary && <span className="text-ink-3">This is the primary field: it names each record.</span>}
        </div>
        {selects && (
          <div className="flex flex-col gap-1.5 text-[12px] text-ink-3">
            Choices
            {choices.map((choice, index) => (
              <div key={choice.id} className="flex items-center gap-1.5">
                <input
                  aria-label={`Choice ${index + 1}`}
                  value={choice.name}
                  maxLength={TABLE_LIMITS.name}
                  onChange={(event) => setChoices(choices.map((each) => (each.id === choice.id ? { ...each, name: event.target.value } : each)))}
                  className={INPUT}
                />
                <button type="button" aria-label={`Remove the choice ${choice.name}`} className="flex size-8 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink" onClick={() => setChoices(choices.filter((each) => each.id !== choice.id))}>
                  <X size={14} aria-hidden />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                aria-label="New choice"
                placeholder="Add a choice"
                value={newChoice}
                onChange={(event) => setNewChoice(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addChoice();
                  }
                }}
                className={INPUT}
              />
              <button type="button" aria-label="Add the choice" className="flex size-8 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink" onClick={addChoice}>
                <Plus size={14} aria-hidden />
              </button>
            </div>
            {choiceTrouble && <span role="alert" className="text-fail-ink">{choiceTrouble}</span>}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button dense variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button dense variant="primary" type="submit" disabled={!valid}>
            {existing ? "Save" : "Create field"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function FieldMenu({
  table,
  fieldId,
  anchor,
  onClose,
  onEdit,
  onInsert,
  change,
}: {
  table: Table;
  fieldId: string;
  anchor: HTMLElement;
  onClose: () => void;
  onEdit: () => void;
  onInsert: (side: "left" | "right") => void;
  change: (edit: (table: Table) => Table, deleted?: string) => void;
}) {
  const field = table.fields.find((each) => each.id === fieldId);
  if (!field) return null;
  const primary = field.id === table.fields[0]!.id;
  const sortBy = (direction: "asc" | "desc") => {
    onClose();
    change((current) => ({ ...current, view: { ...current.view, sorts: [{ fieldId, direction }, ...current.view.sorts.filter((rule) => rule.fieldId !== fieldId)] } }));
  };
  const labels = field.type === "number" ? ["1 → 9", "9 → 1"] : field.type === "checkbox" ? ["Unchecked first", "Checked first"] : ["A → Z", "Z → A"];
  return (
    <FloatingMenu at={anchorBelow(anchor, 228)} width={228} label={`${field.name} field options`} onClose={onClose}>
      <MenuItem icon={<Pencil size={14} />} onSelect={onEdit}>
        Edit field
      </MenuItem>
      {!primary && (
        <MenuItem icon={<ArrowLeftToLine size={14} />} onSelect={() => onInsert("left")}>
          Insert left
        </MenuItem>
      )}
      <MenuItem icon={<ArrowRightToLine size={14} />} disabled={table.fields.length >= TABLE_LIMITS.fields} onSelect={() => onInsert("right")}>
        Insert right
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={<ArrowUpNarrowWide size={14} />} onSelect={() => sortBy("asc")}>
        Sort {labels[0]}
      </MenuItem>
      <MenuItem icon={<ArrowDownWideNarrow size={14} />} onSelect={() => sortBy("desc")}>
        Sort {labels[1]}
      </MenuItem>
      <MenuItem
        icon={<ListFilter size={14} />}
        onSelect={() => {
          onClose();
          change((current) => ({ ...current, view: { ...current.view, filters: [...current.view.filters, { id: tableId("flt"), fieldId, op: defaultOp(field), value: "" }] } }));
        }}
      >
        Filter by this field
      </MenuItem>
      {!primary && (
        <MenuItem
          icon={<EyeOff size={14} />}
          onSelect={() => {
            onClose();
            change((current) => ({ ...current, view: { ...current.view, hidden: [...current.view.hidden, fieldId] } }));
          }}
        >
          Hide field
        </MenuItem>
      )}
      {!primary && (
        <>
          <MenuSeparator />
          <MenuItem
            icon={<Trash2 size={14} />}
            danger
            onSelect={() => {
              onClose();
              change((current) => removeField(current, fieldId), `The field "${table.fields.find((each) => each.id === fieldId)?.name ?? ""}" was deleted.`);
            }}
          >
            Delete field
          </MenuItem>
        </>
      )}
    </FloatingMenu>
  );
}

function HidePanel({ table, anchor, onClose, change }: { table: Table; anchor: HTMLElement; onClose: () => void; change: (edit: (table: Table) => Table) => void }) {
  const others = table.fields.slice(1);
  const setHidden = (hidden: string[]) => change((current) => ({ ...current, view: { ...current.view, hidden } }));
  return (
    <Panel anchor={anchor} width={280} label="Hide fields" onClose={onClose}>
      <p className="mb-2 text-[12px] text-ink-3">Hidden fields are kept, and agents still see them.</p>
      <div className="flex flex-col">
        {others.length === 0 && <p className="py-1 text-[13px] text-ink-3">This table has only its primary field.</p>}
        {others.map((field) => {
          const Icon = FIELD_ICON[field.type];
          const shown = !table.view.hidden.includes(field.id);
          return (
            <label key={field.id} className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-1.5 text-[13px] text-ink hover:bg-hover">
              <input
                type="checkbox"
                checked={shown}
                onChange={(event) => setHidden(event.target.checked ? table.view.hidden.filter((id) => id !== field.id) : [...table.view.hidden, field.id])}
                className="size-3.5 accent-[var(--color-ink-2)]"
              />
              <Icon size={14} aria-hidden className="text-ink-3" />
              <span className="min-w-0 flex-1 truncate">{field.name}</span>
              {shown ? <Eye size={13} aria-hidden className="text-ink-3" /> : <EyeOff size={13} aria-hidden className="text-ink-3" />}
            </label>
          );
        })}
      </div>
      {others.length > 0 && (
        <div className="mt-2 flex gap-2 border-t border-line pt-2">
          <Button dense variant="quiet" onClick={() => setHidden(others.map((field) => field.id))}>
            Hide all
          </Button>
          <Button dense variant="quiet" onClick={() => setHidden([])}>
            Show all
          </Button>
        </div>
      )}
    </Panel>
  );
}

function opsFor(field: Field): FilterOp[] {
  if (field.type === "checkbox") return ["is"];
  if (field.type === "number") return ["is", "isNot", "gt", "lt", "isEmpty", "isNotEmpty"];
  if (field.type === "singleSelect" || field.type === "multiSelect") return ["is", "isNot", "contains", "isEmpty", "isNotEmpty"];
  if (field.type === "date") return ["is", "gt", "lt", "isEmpty", "isNotEmpty"];
  return ["contains", "notContains", "is", "isNot", "isEmpty", "isNotEmpty"];
}

function defaultOp(field: Field): FilterOp {
  return opsFor(field)[0]!;
}

function opLabel(field: Field, op: FilterOp): string {
  if (field.type === "date" && op === "gt") return "is after";
  if (field.type === "date" && op === "lt") return "is before";
  return FILTER_OP_LABEL[op];
}

function FilterPanel({ table, anchor, onClose, change }: { table: Table; anchor: HTMLElement; onClose: () => void; change: (edit: (table: Table) => Table) => void }) {
  const rules = table.view.filters;
  const setRules = (filters: Table["view"]["filters"]) => change((current) => ({ ...current, view: { ...current.view, filters } }));
  return (
    <Panel anchor={anchor} width={560} label="Filter" onClose={onClose}>
      <p className="mb-2 text-[12px] text-ink-3">{rules.length === 0 ? "No filters are applied to this view." : "Show records where every condition is true."}</p>
      <div className="flex flex-col gap-2">
        {rules.map((rule, index) => {
          const field = table.fields.find((each) => each.id === rule.fieldId) ?? table.fields[0]!;
          const needsValue = rule.op !== "isEmpty" && rule.op !== "isNotEmpty";
          const update = (patch: Partial<typeof rule>) => setRules(rules.map((each) => (each.id === rule.id ? { ...each, ...patch } : each)));
          return (
            <div key={rule.id} className="flex flex-wrap items-center gap-1.5">
              <span className="w-12 shrink-0 text-[13px] text-ink-3">{index === 0 ? "Where" : "and"}</span>
              <select
                aria-label="Field"
                value={field.id}
                onChange={(event) => {
                  const next = table.fields.find((each) => each.id === event.target.value)!;
                  update({ fieldId: next.id, op: defaultOp(next), value: "" });
                }}
                className={`${SELECT} max-w-[150px]`}
              >
                {table.fields.map((each) => (
                  <option key={each.id} value={each.id}>
                    {each.name}
                  </option>
                ))}
              </select>
              <select aria-label="Condition" value={rule.op} onChange={(event) => update({ op: event.target.value as FilterOp })} className={SELECT}>
                {opsFor(field).map((op) => (
                  <option key={op} value={op}>
                    {opLabel(field, op)}
                  </option>
                ))}
              </select>
              {needsValue &&
                (field.type === "checkbox" ? (
                  <select aria-label="Value" value={rule.value || "true"} onChange={(event) => update({ value: event.target.value })} className={SELECT}>
                    <option value="true">checked</option>
                    <option value="false">not checked</option>
                  </select>
                ) : field.type === "singleSelect" || field.type === "multiSelect" ? (
                  <select aria-label="Value" value={rule.value} onChange={(event) => update({ value: event.target.value })} className={`${SELECT} min-w-[120px] flex-1`}>
                    <option value="">Any choice</option>
                    {(field.choices ?? []).map((choice) => (
                      <option key={choice.id} value={choice.name}>
                        {choice.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    aria-label="Value"
                    type={field.type === "date" ? "date" : "text"}
                    inputMode={field.type === "number" ? "decimal" : undefined}
                    placeholder="Enter a value"
                    value={rule.value}
                    onChange={(event) => update({ value: event.target.value })}
                    className={`${INPUT} !w-auto min-w-[120px] flex-1`}
                  />
                ))}
              <button aria-label="Remove this condition" className="flex size-8 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink" onClick={() => setRules(rules.filter((each) => each.id !== rule.id))}>
                <Trash2 size={14} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-3">
        <Button
          dense
          variant="quiet"
          icon={<Plus size={14} aria-hidden />}
          onClick={() => {
            const field = table.fields[0]!;
            setRules([...rules, { id: tableId("flt"), fieldId: field.id, op: defaultOp(field), value: "" }]);
          }}
        >
          Add condition
        </Button>
      </div>
    </Panel>
  );
}

function SortPanel({ table, anchor, onClose, change }: { table: Table; anchor: HTMLElement; onClose: () => void; change: (edit: (table: Table) => Table) => void }) {
  const rules = table.view.sorts;
  const setRules = (sorts: Table["view"]["sorts"]) => change((current) => ({ ...current, view: { ...current.view, sorts } }));
  const unused = table.fields.filter((field) => !rules.some((rule) => rule.fieldId === field.id));
  return (
    <Panel anchor={anchor} width={400} label="Sort" onClose={onClose}>
      <p className="mb-2 text-[12px] text-ink-3">{rules.length === 0 ? "Records are in the order they were added." : "Sort by"}</p>
      <div className="flex flex-col gap-2">
        {rules.map((rule) => {
          const field = table.fields.find((each) => each.id === rule.fieldId);
          if (!field) return null;
          const words = field.type === "number" ? ["1 → 9", "9 → 1"] : field.type === "checkbox" ? ["Unchecked first", "Checked first"] : ["A → Z", "Z → A"];
          return (
            <div key={rule.fieldId} className="flex items-center gap-1.5">
              <select
                aria-label="Sort field"
                value={rule.fieldId}
                onChange={(event) => setRules(rules.map((each) => (each.fieldId === rule.fieldId ? { ...each, fieldId: event.target.value } : each)))}
                className={`${SELECT} min-w-0 flex-1`}
              >
                {[field, ...unused].map((each) => (
                  <option key={each.id} value={each.id}>
                    {each.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Direction"
                value={rule.direction}
                onChange={(event) => setRules(rules.map((each) => (each.fieldId === rule.fieldId ? { ...each, direction: event.target.value as "asc" | "desc" } : each)))}
                className={SELECT}
              >
                <option value="asc">{words[0]}</option>
                <option value="desc">{words[1]}</option>
              </select>
              <button aria-label={`Stop sorting by ${field.name}`} className="flex size-8 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink" onClick={() => setRules(rules.filter((each) => each.fieldId !== rule.fieldId))}>
                <X size={14} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
      {unused.length > 0 && (
        <div className="mt-3">
          <Button dense variant="quiet" icon={<Plus size={14} aria-hidden />} onClick={() => setRules([...rules, { fieldId: unused[0]!.id, direction: "asc" }])}>
            {rules.length === 0 ? "Pick a field to sort by" : "Add another sort"}
          </Button>
        </div>
      )}
    </Panel>
  );
}

// ---- An expanded record ---------------------------------------------------------------

function RecordPanel({
  table,
  record,
  position,
  onPrevious,
  onNext,
  onWrite,
  onDelete,
  onClose,
}: {
  table: Table;
  record: TableRecord;
  position: string | null;
  onPrevious?: () => void;
  onNext?: () => void;
  onWrite: (fieldId: string, raw: unknown) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const primary = table.fields[0]!;
  const title = displayValue(primary, record.cells[primary.id]) || "Unnamed record";
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !(event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement)) onClose();
    };
    document.addEventListener("keydown", onKey);
    dialog.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-0 sm:p-6" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="catervas-pop flex h-full w-full max-w-[720px] flex-col overflow-hidden border-line-mid bg-panel shadow-[var(--shadow-pop)] outline-none sm:h-auto sm:max-h-[calc(100vh-48px)] sm:rounded-xl sm:border"
      >
        <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line px-3">
          <button aria-label="Previous record" disabled={!onPrevious} onClick={onPrevious} className="flex size-8 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink disabled:opacity-40">
            <ChevronLeft size={16} aria-hidden />
          </button>
          <button aria-label="Next record" disabled={!onNext} onClick={onNext} className="flex size-8 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink disabled:opacity-40">
            <ChevronRight size={16} aria-hidden />
          </button>
          {position && <span className="tabular px-1 text-[12px] text-ink-3">{position}</span>}
          <div className="ml-auto flex items-center gap-1">
            <Button dense variant="quiet" icon={<Trash2 size={14} aria-hidden />} onClick={onDelete}>
              Delete record
            </Button>
            <button aria-label="Close" onClick={onClose} className="flex size-8 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink">
              <X size={16} aria-hidden />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-8">
          <h2 className="mb-5 text-[22px] font-semibold tracking-tight text-ink">{title}</h2>
          <div className="flex flex-col gap-5">
            {table.fields.map((field) => (
              <RecordField key={`${record.id}-${field.id}`} field={field} value={record.cells[field.id]} onWrite={(raw) => onWrite(field.id, raw)} />
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function RecordField({ field, value, onWrite }: { field: Field; value: CellValue | undefined; onWrite: (raw: unknown) => void }) {
  const Icon = FIELD_ICON[field.type];
  const id = `record-field-${field.id}`;
  const label = (
    <label htmlFor={id} className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-ink-3">
      <Icon size={13} aria-hidden />
      {field.name}
    </label>
  );
  if (field.type === "checkbox") {
    return (
      <div>
        {label}
        <input id={id} type="checkbox" checked={value === true} onChange={(event) => onWrite(event.target.checked)} className="size-4 accent-[var(--color-ink-2)]" />
      </div>
    );
  }
  if (field.type === "singleSelect" || field.type === "multiSelect") {
    const ids = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    return (
      <div>
        {label}
        <div id={id} className="flex flex-wrap gap-1.5">
          {(field.choices ?? []).map((choice) => {
            const on = ids.includes(choice.id);
            return (
              <button
                key={choice.id}
                aria-pressed={on}
                className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] ${on ? "border-ink-3 bg-active text-ink" : "border-line-mid text-ink-3 hover:text-ink"}`}
                onClick={() => {
                  const names = (field.choices ?? []).filter((each) => (each.id === choice.id ? !on : ids.includes(each.id))).map((each) => each.name);
                  onWrite(field.type === "singleSelect" ? (on ? null : choice.name) : names);
                }}
              >
                {on && <Check size={12} aria-hidden />}
                {choice.name}
              </button>
            );
          })}
          {(field.choices ?? []).length === 0 && <span className="text-[13px] text-ink-3">No choices yet. Add them from the field's menu.</span>}
        </div>
      </div>
    );
  }
  return (
    <div>
      {label}
      <FreeInput id={id} field={field} value={value} onWrite={onWrite} />
    </div>
  );
}

/** A text box that saves when it loses focus, for the expanded record. */
function FreeInput({ id, field, value, onWrite }: { id: string; field: Field; value: CellValue | undefined; onWrite: (raw: unknown) => void }) {
  const initial = field.type === "number" && typeof value === "number" ? String(value) : displayValue(field, value);
  const [text, setText] = useState(initial);
  const [reason, setReason] = useState<string | null>(null);
  useEffect(() => setText(initial), [initial]);
  const save = () => {
    if (text === initial) return;
    // A value the field cannot hold goes back to what was there, and the reason is shown under
    // the box, where it used to be drawn behind the record's dimmed background with the refused
    // value left in the box as if it had been saved.
    const checked = coerceValue(field, text, true);
    if (!checked.ok) {
      setText(initial);
      setReason(checked.reason);
      return;
    }
    setReason(null);
    onWrite(text);
  };
  const note = reason && (
    <p id={`${id}-reason`} role="alert" className="mt-1 text-[12px] text-fail-ink">
      {reason}
    </p>
  );
  if (field.type === "longText") {
    return (
      <>
        <textarea id={id} value={text} onChange={(event) => setText(event.target.value)} onBlur={save} rows={4} className="w-full resize-y rounded-md border border-line-mid bg-input p-2.5 text-[14px] leading-relaxed text-ink outline-none focus:border-focus" />
        {note}
      </>
    );
  }
  return (
    <>
    <input
      aria-describedby={reason ? `${id}-reason` : undefined}
      id={id}
      type={field.type === "date" ? "date" : "text"}
      inputMode={field.type === "number" ? "decimal" : undefined}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => event.key === "Enter" && (event.currentTarget as HTMLInputElement).blur()}
      className={`${INPUT} h-9 text-[14px] ${field.type === "number" ? "tabular" : ""}`}
    />
    {note}
    </>
  );
}
