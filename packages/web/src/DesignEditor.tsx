import {
  BringToFront,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  Download,
  Image as ImageIcon,
  Minus,
  Play,
  MessageCircle,
  Plus,
  Presentation,
  Redo2,
  SendToBack,
  Square,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  designId,
  layoutPieces,
  LAYOUTS,
  textHeight,
  TYPEFACES,
  type Design,
  type DesignChange,
  type DesignPage,
  type LayoutName,
  type Piece,
  type PieceInput,
  type TypefaceId,
} from "@catervas/core";
import "./design-fonts.css";
import { PageView, PieceContent, pieceStyle } from "./DesignPage";
import { inverseOf, useDesign } from "./designSync";
import { anchorBelow, FloatingMenu, MenuItem } from "./Menu";
import { store, useCatervas } from "./store";
import { Button, FIELD } from "./ui";
import { itemWord, type WorkspaceItemSummary } from "./workspaceItems";

/** A piece's place and size as numbers, whatever kind it is. A line's box is the one around its two ends. */
function frameOf(piece: Piece, height: number): { x: number; y: number; w: number; h: number } {
  if (piece.kind === "line") {
    return { x: Math.min(piece.x1, piece.x2), y: Math.min(piece.y1, piece.y2), w: Math.abs(piece.x2 - piece.x1), h: Math.abs(piece.y2 - piece.y1) };
  }
  return { x: piece.x, y: piece.y, w: piece.w, h: piece.kind === "text" ? height : piece.h };
}

/** Where a menu of this many rows goes when its button is at the foot of the page: just above the button. */
function above(button: HTMLElement | null, rows: number): { top: number; left: number } {
  const rect = button?.getBoundingClientRect();
  return { top: Math.max(8, (rect?.top ?? 0) - rows * 32 - 14), left: rect?.left ?? 0 };
}

function nameOf(piece: Piece): string {
  if (piece.kind !== "text") return piece.kind === "shape" ? "this shape" : piece.kind === "line" ? "this line" : "this picture";
  const words = piece.text.replace(/\s+/g, " ").trim();
  return `“${words.length > 28 ? `${words.slice(0, 28)}…` : words}”`;
}

function ago(time: number): string {
  const minutes = Math.round((Date.now() - time) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const isDark = (colour: string) => {
  const part = (at: number) => parseInt(colour.slice(at, at + 2), 16);
  return part(1) * 0.299 + part(3) * 0.587 + part(5) * 0.114 < 128;
};

function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 900px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 900px)");
    const listen = () => setWide(query.matches);
    query.addEventListener("change", listen);
    return () => query.removeEventListener("change", listen);
  }, []);
  return wide;
}

/** The piece last copied with Ctrl+C, kept while the dashboard is open. */
let copied: Piece | null = null;

type Drag =
  | { mode: "move"; id: string; sx: number; sy: number; start: Piece; moved: boolean }
  | { mode: "resize"; id: string; handle: string; sx: number; sy: number; start: Piece; moved: boolean };

interface Step {
  undo: DesignChange[];
  redo: DesignChange[];
}

/**
 * Slides or a creative, open in the dashboard. Left to right: the strip of
 * pages, the stage where pieces are selected, moved, resized and retyped, and
 * the details of what is selected. On a narrow screen it can be looked
 * through and presented, and editing by hand is left to wider ones.
 */
export default function DesignEditor({ groupId, item }: { groupId: string; item: WorkspaceItemSummary }) {
  const sync = useDesign(item.id);
  const { design } = sync;
  const what = itemWord(item);
  const wide = useWide();
  const [pageId, setPageId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [live, setLive] = useState<{ id: string; set: Record<string, number> } | null>(null);
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [presenting, setPresenting] = useState<number | null>(null);
  const [menu, setMenu] = useState<null | "export" | "layout">(null);
  const [exporting, setExporting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [warnFonts, setWarnFonts] = useState<string[] | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const agents = useCatervas().agents.filter((agent) => agent.group?.id === groupId);
  const [agentId, setAgentId] = useState<string | null>(() => localStorage.getItem(`catervas.design.agent.${item.id}`));
  const agent = agents.find((each) => each.id === agentId) ?? agents[0];
  const [, setHistoryTick] = useState(0);
  const history = useRef<{ undo: Step[]; redo: Step[] }>({ undo: [], redo: [] });
  const drag = useRef<Drag | null>(null);
  const lastPress = useRef({ id: "", at: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const elements = useRef(new Map<string, HTMLElement>());
  const exportButton = useRef<HTMLButtonElement>(null);
  const layoutButton = useRef<HTMLButtonElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });

  const pictureUrl = useCallback((fileId: string) => store.fileUrl(groupId, fileId), [groupId]);
  const pageIndex = design ? Math.max(0, design.pages.findIndex((page) => page.id === pageId)) : 0;
  const page = design?.pages[pageIndex];
  const piece = page?.pieces.find((each) => each.id === selected);

  // The page that was open may have been deleted, here or by an agent.
  useEffect(() => {
    if (design && !design.pages.some((each) => each.id === pageId)) setPageId(design.pages[0]!.id);
  }, [design, pageId]);
  useEffect(() => {
    if (selected && !piece) setSelected(null);
  }, [selected, piece]);

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => setRoom({ w: element.clientWidth, h: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [design === null]);

  // Retyping begins with the words selected and the keyboard in them, as in any slides program.
  useEffect(() => {
    const element = editing ? elements.current.get(editing) : undefined;
    if (!element) return;
    element.focus();
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }, [editing]);

  /** Make a change and remember how to undo it. */
  const act = useCallback(
    (change: DesignChange) => {
      if (!design) return;
      const undo = inverseOf(design, change);
      if (!sync.change(change)) return;
      history.current.undo.push({ undo, redo: [change] });
      if (history.current.undo.length > 100) history.current.undo.shift();
      history.current.redo = [];
      setHistoryTick((tick) => tick + 1);
    },
    [design, sync.change],
  );
  const step = useCallback(
    (from: "undo" | "redo") => {
      const taken = history.current[from].pop();
      if (!taken) return;
      for (const change of taken[from]) sync.change(change);
      history.current[from === "undo" ? "redo" : "undo"].push(taken);
      setSelected(null);
      setHistoryTick((tick) => tick + 1);
    },
    [sync.change],
  );

  const set = useCallback(
    (id: string, values: Record<string, unknown>) => {
      if (page) act({ op: "changePieces", page: page.id, changes: [{ id, set: values }] });
    },
    [act, page],
  );

  const add = useCallback(
    (input: PieceInput) => {
      if (!page) return;
      const id = designId("pc");
      act({ op: "addPieces", page: page.id, pieces: [{ ...input, id }] });
      setSelected(id);
    },
    [act, page],
  );

  const remove = useCallback(() => {
    if (page && selected) act({ op: "deletePieces", page: page.id, ids: [selected] });
    setSelected(null);
  }, [act, page, selected]);

  const duplicate = useCallback(() => {
    if (!piece) return;
    const { id: _id, ...rest } = piece;
    const moved = piece.kind === "line" ? { x1: piece.x1 + 40, y1: piece.y1 + 40, x2: piece.x2 + 40, y2: piece.y2 + 40 } : { x: piece.x + 40, y: piece.y + 40 };
    add({ ...rest, ...moved });
  }, [add, piece]);

  const scale = design && room.w > 0 ? Math.max(0.02, Math.min((room.w - (wide ? 112 : 24)) / design.size.w, (room.h - (wide ? 112 : 24)) / design.size.h)) : 0;
  const frame = design ? { left: (room.w - design.size.w * scale) / 2, top: (room.h - design.size.h * scale) / 2 } : { left: 0, top: 0 };
  const shown = useCallback((each: Piece): Piece => (live && live.id === each.id ? ({ ...each, ...live.set } as Piece) : each), [live]);
  const heightOf = (each: Piece) => (each.kind === "text" ? (elements.current.get(each.id)?.offsetHeight ?? textHeight(each)) : 0);

  // ---- Moving and resizing with the pointer --------------------------------

  const begin = (event: ReactPointerEvent, target: Piece, handle?: string) => {
    if (!wide || editing === target.id) return;
    event.stopPropagation();
    event.preventDefault();
    setSelected(target.id);
    // A second press on the same words soon after the first begins retyping. The stage holds the
    // pointer while a piece may be dragged, so the browser's own double-click never reaches the piece.
    const last = lastPress.current;
    lastPress.current = { id: target.id, at: event.timeStamp };
    if (!handle && target.kind === "text" && last.id === target.id && event.timeStamp - last.at < 450) {
      setEditing(target.id);
      return;
    }
    drag.current = handle
      ? { mode: "resize", id: target.id, handle, sx: event.clientX, sy: event.clientY, start: target, moved: false }
      : { mode: "move", id: target.id, sx: event.clientX, sy: event.clientY, start: target, moved: false };
    stage.current?.setPointerCapture(event.pointerId);
  };

  const onMove = (event: ReactPointerEvent) => {
    const now = drag.current;
    if (!now || !design || !page) return;
    if (!now.moved && Math.abs(event.clientX - now.sx) + Math.abs(event.clientY - now.sy) < 4) return;
    now.moved = true;
    let dx = (event.clientX - now.sx) / scale;
    let dy = (event.clientY - now.sy) / scale;
    const start = now.start;
    if (now.mode === "move") {
      // A piece lines itself up with the page's edges and middle and with the other pieces when it comes close.
      const box = frameOf(start, heightOf(start));
      const near = 6 / scale;
      const xs = [0, design.size.w / 2, design.size.w];
      const ys = [0, design.size.h / 2, design.size.h];
      for (const other of page.pieces) {
        if (other.id === start.id) continue;
        const o = frameOf(other, heightOf(other));
        xs.push(o.x, o.x + o.w / 2, o.x + o.w);
        ys.push(o.y, o.y + o.h / 2, o.y + o.h);
      }
      const snap = (at: number, extent: number, lines: number[]): [number, number | null] => {
        for (const line of lines) {
          for (const offset of [0, extent / 2, extent]) {
            if (Math.abs(at + offset - line) <= near) return [line - offset - at, line];
          }
        }
        return [0, null];
      };
      const [fixX, lineX] = snap(box.x + dx, box.w, xs);
      const [fixY, lineY] = snap(box.y + dy, box.h, ys);
      dx += fixX;
      dy += fixY;
      setGuides({ x: lineX === null ? [] : [lineX], y: lineY === null ? [] : [lineY] });
      setLive({
        id: start.id,
        set:
          start.kind === "line"
            ? { x1: Math.round(start.x1 + dx), y1: Math.round(start.y1 + dy), x2: Math.round(start.x2 + dx), y2: Math.round(start.y2 + dy) }
            : { x: Math.round(start.x + dx), y: Math.round(start.y + dy) },
      });
      return;
    }
    if (start.kind === "line") {
      setLive({
        id: start.id,
        set: now.handle === "p1" ? { x1: Math.round(start.x1 + dx), y1: Math.round(start.y1 + dy) } : { x2: Math.round(start.x2 + dx), y2: Math.round(start.y2 + dy) },
      });
      return;
    }
    const next: Record<string, number> = {};
    if (now.handle.includes("e")) next.w = Math.max(20, Math.round(start.w + dx));
    if (now.handle.includes("w")) {
      next.w = Math.max(20, Math.round(start.w - dx));
      next.x = start.x + start.w - next.w;
    }
    if (start.kind !== "text") {
      if (now.handle.includes("s")) next.h = Math.max(4, Math.round(start.h + dy));
      if (now.handle.includes("n")) {
        next.h = Math.max(4, Math.round(start.h - dy));
        next.y = start.y + start.h - next.h;
      }
    }
    setLive({ id: start.id, set: next });
  };

  const onUp = () => {
    const now = drag.current;
    drag.current = null;
    setGuides({ x: [], y: [] });
    if (now?.moved && live && live.id === now.id) set(now.id, live.set);
    setLive(null);
  };

  // ---- The keyboard ---------------------------------------------------------

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!design || !page) return;
      const typing = (event.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable]");
      if (presenting !== null) {
        if (event.key === "Escape") setPresenting(null);
        else if (["ArrowRight", "ArrowDown", " ", "Enter", "PageDown"].includes(event.key)) {
          event.preventDefault();
          setPresenting(presenting + 1 >= design.pages.length ? null : presenting + 1);
        } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) setPresenting(Math.max(0, presenting - 1));
        return;
      }
      if (typing || menu) return;
      // Enter and Space on a button press that button, and any key inside a box that asks something belongs to the box.
      // Delete still removes the selected piece after a button was pressed, since a button has no use for it.
      const target = event.target as HTMLElement | null;
      if (target?.closest("[role=dialog], [role=alertdialog]")) return;
      if (target?.closest("button, a") && (event.key === "Enter" || event.key === " ")) return;
      const command = event.ctrlKey || event.metaKey;
      if (wide && command && event.key.toLowerCase() === "z") {
        event.preventDefault();
        return step(event.shiftKey ? "redo" : "undo");
      }
      if (wide && command && event.key.toLowerCase() === "d" && piece) {
        event.preventDefault();
        return duplicate();
      }
      // Copy and paste stay inside Catervas: a copied piece can be pasted on any page of any design that is open.
      if (wide && command && event.key.toLowerCase() === "c" && piece) {
        copied = piece;
        return;
      }
      if (wide && command && event.key.toLowerCase() === "v" && copied) {
        event.preventDefault();
        const { id: _id, ...rest } = copied;
        const here = page.pieces.some((each) => each.id === copied!.id) ? 40 : 0;
        return add(copied.kind === "line" ? { ...rest, x1: copied.x1 + here, y1: copied.y1 + here, x2: copied.x2 + here, y2: copied.y2 + here } : { ...rest, x: copied.x + here, y: copied.y + here });
      }
      if (!piece || !wide) {
        // With nothing selected the arrow keys go from page to page.
        const by = ["ArrowDown", "PageDown"].includes(event.key) ? 1 : ["ArrowUp", "PageUp"].includes(event.key) ? -1 : 0;
        const next = design.pages[pageIndex + by];
        if (by !== 0 && next) {
          event.preventDefault();
          setPageId(next.id);
        }
        return;
      }
      const far = event.shiftKey ? 20 : 2;
      const moves: Record<string, [number, number]> = { ArrowLeft: [-far, 0], ArrowRight: [far, 0], ArrowUp: [0, -far], ArrowDown: [0, far] };
      const move = moves[event.key];
      if (move) {
        event.preventDefault();
        set(piece.id, piece.kind === "line" ? { x1: piece.x1 + move[0], y1: piece.y1 + move[1], x2: piece.x2 + move[0], y2: piece.y2 + move[1] } : { x: piece.x + move[0], y: piece.y + move[1] });
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        remove();
      } else if (event.key === "Enter" && piece.kind === "text") {
        event.preventDefault();
        setEditing(piece.id);
      } else if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [design, page, pageIndex, piece, presenting, menu, wide, step, duplicate, remove, set, add]);

  // ---- Pages ----------------------------------------------------------------

  const addPage = (layout: LayoutName) => {
    if (!design || !page) return;
    const id = designId("pg");
    const pieces = layoutPieces(layout, {}, design.size, page.background).map((each) => ({ ...each, id: designId("pc") }));
    act({ op: "addPage", id, background: page.background, pieces, at: pageIndex + 1 });
    setPageId(id);
    setSelected(null);
    setMenu(null);
  };
  const deletePage = (target: DesignPage) => {
    act({ op: "deletePage", page: target.id });
    setSelected(null);
  };

  const addPicture = async (file: File) => {
    if (!design) return;
    setProblem(null);
    try {
      const kept = await store.uploadPicture(groupId, file);
      // A new picture takes at most half the page and keeps its own proportions.
      const ratio = kept.width && kept.height ? kept.width / kept.height : 4 / 3;
      const w = Math.round(Math.min(design.size.w * 0.5, design.size.h * 0.5 * ratio));
      const h = Math.round(w / ratio);
      add({ kind: "picture", file: kept.id, x: Math.round((design.size.w - w) / 2), y: Math.round((design.size.h - h) / 2), w, h, fit: "fill" });
    } catch (failure) {
      setProblem((failure as Error).message);
    }
  };

  const exportPictures = async (times: number) => {
    if (!design) return;
    setMenu(null);
    setExporting(true);
    setProblem(null);
    try {
      // The code that makes pictures is fetched only when pictures are first asked for.
      const { downloadPictures } = await import("./designExport");
      await downloadPictures(design, item.name, pictureUrl, times);
    } catch (failure) {
      setProblem(`The pictures could not be made. ${(failure as Error).message}`);
    } finally {
      setExporting(false);
    }
  };

  // What an agent last changed is kept with the design, so it is still pointed at after the page is opened again.
  const agentChange = design?.agentChange;
  const exportPowerPoint = async (anyway: boolean) => {
    if (!design) return;
    setMenu(null);
    setProblem(null);
    try {
      const { downloadPowerPoint, unsafeTypefaces } = await import("./designPptx");
      const unsafe = unsafeTypefaces(design);
      // The owner is told what PowerPoint will do with these typefaces before anything is downloaded.
      if (unsafe.length > 0 && !anyway) return setWarnFonts(unsafe);
      setWarnFonts(null);
      setExporting(true);
      await downloadPowerPoint(design, item.name, pictureUrl);
    } catch (failure) {
      setProblem(`The PowerPoint file could not be made. ${(failure as Error).message}`);
    } finally {
      setExporting(false);
    }
  };

  const sendAsk = async () => {
    if (!ask || !agent || !page || ask.text.trim() === "") return;
    setAsk({ ...ask, sending: true, error: null });
    try {
      const answer = await store.askAboutDesign(item.id, { agentId: agent.id, pageId: page.id, pieceId: ask.pieceId, text: ask.text.trim() });
      localStorage.setItem(`catervas.design.agent.${item.id}`, agent.id);
      setAsk({ ...ask, sending: false, error: null, sent: { agent: agent.name, agentId: agent.id, ...answer } });
    } catch (failure) {
      setAsk({ ...ask, sending: false, error: (failure as Error).message });
    }
  };

  const touchedHere = useMemo(() => new Set(agentChange && page ? agentChange.pieceIds.filter((id) => page.pieces.some((each) => each.id === id)) : []), [agentChange, page]);

  if (sync.error) return <p className="px-6 py-16 text-center text-[13px] text-fail-ink">These {what} could not be opened. {sync.error}</p>;
  if (!design || !page || !sync.item) {
    return (
      <div className="flex flex-1 items-center justify-center py-16 text-[13px] text-ink-3" role="status">
        Opening the {what}…
      </div>
    );
  }

  const centre = { x: design.size.w / 2, y: design.size.h / 2 };
  const ink = isDark(page.background) ? "#E6E4DF" : "#0C0E10";
  const box = piece ? frameOf(shown(piece), heightOf(shown(piece))) : null;
  const touchedPage = agentChange?.pageId ? design.pages.findIndex((each) => each.id === agentChange.pageId) : -1;
  // A page of slides is a slide; a design with one page, such as a creative, shows no number at all.
  const single = design.pages.length === 1;
  const slideWord = what === "creative" ? "creative" : "slide";
  const thisOne = `this ${slideWord}`;
  const thumbWidth = design.size.w >= design.size.h ? 148 : 100;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {agentChange && (
        <div role="status" className="flex flex-wrap items-center gap-3 border-b border-line bg-work-soft px-4 py-2 text-[13px] text-work-ink md:px-6">
          <span className="min-w-0 flex-1">
            {agentChange.by} changed {touchedPage >= 0 && !single ? `slide ${touchedPage + 1}` : what === "creative" ? "this creative" : "these slides"}.
            {touchedHere.size > 0 ? " What it changed is outlined with a dashed line." : ""}
          </span>
          {touchedPage >= 0 && touchedPage !== pageIndex && (
            <Button dense onClick={() => setPageId(design.pages[touchedPage]!.id)}>
              Show slide {touchedPage + 1}
            </Button>
          )}
          <Button dense onClick={() => void sync.settle("undo")}>
            Undo its change
          </Button>
          <Button variant="quiet" dense onClick={() => void sync.settle("keep")}>
            Keep it
          </Button>
        </div>
      )}
      {warnFonts && (
        <div role="alertdialog" aria-label="Before you download" className="flex flex-wrap items-center gap-3 border-b border-line bg-wait-soft px-4 py-2 text-[13px] text-wait-ink md:px-6">
          <span className="min-w-0 flex-1">
            A PowerPoint file does not carry its typefaces. These {what} use {listed(warnFonts)}. On a computer that does not have {warnFonts.length === 1 ? "it" : "them"}, PowerPoint
            draws the words in another typeface and lines may break differently. To avoid that, set the words in Arial, Times New Roman or Courier New, or send pictures.
          </span>
          <Button variant="primary" dense onClick={() => void exportPowerPoint(true)}>
            Download anyway
          </Button>
          <Button variant="quiet" dense onClick={() => setWarnFonts(null)}>
            Cancel
          </Button>
        </div>
      )}
      {problem && (
        <div role="alert" className="flex items-center gap-3 border-b border-line bg-fail-soft px-4 py-2 text-[13px] text-fail-ink md:px-6">
          <span className="min-w-0 flex-1">{problem}</span>
          <Button variant="quiet" dense onClick={() => setProblem(null)}>
            OK
          </Button>
        </div>
      )}

      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-3">
        {wide && (
          <div role="toolbar" aria-label={`Add to the ${slideWord}`} className="flex items-center gap-0.5">
            <Tool label="Text" icon={<Type size={15} aria-hidden />} onClick={() => add({ kind: "text", x: Math.round(centre.x - 320), y: Math.round(centre.y - 40), w: 640, text: "New text", size: Math.round(Math.min(design.size.w, design.size.h) * 0.045), weight: 500, color: ink })} />
            <Tool label="Picture" icon={<ImageIcon size={15} aria-hidden />} onClick={() => filePicker.current?.click()} />
            <Tool label="Box" icon={<Square size={15} aria-hidden />} onClick={() => add({ kind: "shape", shape: "box", x: Math.round(centre.x - 200), y: Math.round(centre.y - 130), w: 400, h: 260, fill: "#697C70", radius: 16 })} />
            <Tool label="Ellipse" icon={<Circle size={15} aria-hidden />} onClick={() => add({ kind: "shape", shape: "ellipse", x: Math.round(centre.x - 150), y: Math.round(centre.y - 150), w: 300, h: 300, fill: "#697C70" })} />
            <Tool label="Line" icon={<Minus size={15} aria-hidden />} onClick={() => add({ kind: "line", x1: Math.round(centre.x - 300), y1: Math.round(centre.y), x2: Math.round(centre.x + 300), y2: Math.round(centre.y), color: ink, thickness: 4 })} />
            <span aria-hidden className="mx-1.5 h-4 w-px bg-line-mid" />
            <Tool label="Undo" iconOnly icon={<Undo2 size={15} aria-hidden />} disabled={history.current.undo.length === 0} onClick={() => step("undo")} />
            <Tool label="Redo" iconOnly icon={<Redo2 size={15} aria-hidden />} disabled={history.current.redo.length === 0} onClick={() => step("redo")} />
            <input
              ref={filePicker}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              className="hidden"
              aria-label="Choose a picture"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void addPicture(file);
              }}
            />
          </div>
        )}
        <span className="flex-1" />
        <span className="tabular truncate text-[12px] text-ink-3 max-sm:hidden">
          {single ? "" : `Slide ${pageIndex + 1} of ${design.pages.length} · `}Edited {sync.item.updatedBy ? `by ${sync.item.updatedBy} ` : ""}
          {ago(sync.item.updatedAt)}
        </span>
        <span aria-live="polite" className={`mx-2 shrink-0 text-[12px] ${sync.status === "failed" ? "text-fail-ink" : "text-ink-3"}`}>
          {sync.status === "saved" ? "Saved" : sync.status === "saving" ? "Saving…" : `Not saved${sync.saveError ? `: ${sync.saveError}` : ""}`}
        </span>
        {design.pages.length > 1 && (
          <Button variant="primary" dense icon={<Play size={14} aria-hidden />} onClick={() => setPresenting(pageIndex)}>
            Present
          </Button>
        )}
        <Button ref={exportButton} dense aria-haspopup="menu" aria-expanded={menu === "export"} aria-busy={exporting} disabled={exporting} icon={<Download size={14} aria-hidden />} onClick={() => setMenu(menu === "export" ? null : "export")}>
          {exporting ? "Making the file…" : "Export"}
        </Button>
        {menu === "export" && (
          <FloatingMenu at={anchorBelow(exportButton.current, 260)} width={260} label="Export" onClose={() => setMenu(null)} opener={exportButton}>
            <MenuItem icon={<ImageIcon size={14} />} onSelect={() => void exportPictures(1)}>
              Pictures, at full size
            </MenuItem>
            <MenuItem icon={<ImageIcon size={14} />} onSelect={() => void exportPictures(2)}>
              Pictures, at twice the size
            </MenuItem>
            <MenuItem icon={<Presentation size={14} />} onSelect={() => void exportPowerPoint(false)}>
              PowerPoint file
            </MenuItem>
          </FloatingMenu>
        )}
      </div>

      <div className="relative flex min-h-0 flex-1 max-[899px]:flex-col-reverse">
        <aside aria-label="Slides" className="flex shrink-0 flex-col border-line min-[900px]:w-[212px] min-[900px]:border-r max-[899px]:border-t">
          <ol className="flex min-h-0 flex-1 gap-2.5 overflow-auto p-3 min-[900px]:flex-col">
            {design.pages.map((each, index) => (
              <li key={each.id} className="group/page flex shrink-0 gap-2">
                <span className="tabular w-4 pt-0.5 text-right text-[12px] text-ink-3">{index + 1}</span>
                <span className="relative">
                  <button
                    aria-label={`Slide ${index + 1}`}
                    aria-current={index === pageIndex ? "true" : undefined}
                    className={`block overflow-hidden rounded-[5px] outline-offset-2 ${index === pageIndex ? "outline-2 outline-primary" : "outline-1 outline-line-mid"}`}
                    style={{ outlineStyle: "solid" }}
                    onClick={() => {
                      setPageId(each.id);
                      setSelected(null);
                    }}
                  >
                    <span className="pointer-events-none block">
                      <PageView page={each} size={design.size} scale={thumbWidth / design.size.w} pictureUrl={pictureUrl} />
                    </span>
                  </button>
                  {wide && design.pages.length > 1 && (
                    <span className="absolute top-1 right-1 flex gap-0.5 rounded-md bg-raised opacity-0 shadow-pop group-focus-within/page:opacity-100 group-hover/page:opacity-100">
                      {(
                        [
                          ["Move this slide earlier", index > 0, <ChevronUp key="up" size={13} aria-hidden />, () => act({ op: "changePage", page: each.id, to: index - 1 })],
                          ["Move this slide later", index < design.pages.length - 1, <ChevronDown key="down" size={13} aria-hidden />, () => act({ op: "changePage", page: each.id, to: index + 1 })],
                          ["Delete this slide", true, <Trash2 key="delete" size={13} aria-hidden />, () => deletePage(each)],
                        ] as const
                      ).map(([label, can, icon, run]) => (
                        <button
                          key={label}
                          aria-label={`${label.replace("this slide", `slide ${index + 1}`)}`}
                          title={label}
                          disabled={!can}
                          className="flex size-6 items-center justify-center rounded-md text-ink-2 hover:bg-hover hover:text-ink disabled:opacity-30"
                          onClick={run}
                        >
                          {icon}
                        </button>
                      ))}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {wide && (
            <div className="p-3 pt-0 pl-9">
              <Button ref={layoutButton} className="w-full justify-center" aria-haspopup="menu" aria-expanded={menu === "layout"} icon={<Plus size={14} aria-hidden />} onClick={() => setMenu(menu === "layout" ? null : "layout")}>
                Add a slide
              </Button>
              {menu === "layout" && (
                <FloatingMenu at={above(layoutButton.current, Object.keys(LAYOUTS).length)} width={250} label="Add a slide" onClose={() => setMenu(null)} opener={layoutButton}>
                  {(Object.keys(LAYOUTS) as LayoutName[]).map((layout) => (
                    <MenuItem key={layout} icon={<Plus size={14} />} onSelect={() => addPage(layout)}>
                      {LAYOUTS[layout].name}
                    </MenuItem>
                  ))}
                </FloatingMenu>
              )}
            </div>
          )}
        </aside>

        <div
          ref={stage}
          className="relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden bg-sunken"
          onPointerDown={() => {
            if (editing) return;
            setSelected(null);
          }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {scale > 0 && (
            <div className="absolute outline outline-1 outline-line-mid" style={frame}>
              <PageView
                page={page}
                size={design.size}
                scale={scale}
                pictureUrl={pictureUrl}
                renderPiece={(raw) => {
                  const each = shown(raw);
                  const typing = editing === each.id && each.kind === "text";
                  return (
                    <div
                      key={each.id}
                      ref={(element) => {
                        if (element) elements.current.set(each.id, element);
                        else elements.current.delete(each.id);
                      }}
                      role={wide ? "button" : undefined}
                      tabIndex={wide && !typing ? 0 : undefined}
                      aria-label={each.kind === "text" ? `Text: ${nameOf(each)}` : each.kind}
                      contentEditable={typing ? "plaintext-only" : undefined}
                      suppressContentEditableWarning
                      style={{ ...pieceStyle(each), cursor: typing ? "text" : "default", userSelect: typing ? "text" : "none", outline: "none" }}
                      onPointerDown={(event) => begin(event, raw)}
                      onFocus={() => !drag.current && wide && setSelected(each.id)}
                      onDoubleClick={() => wide && each.kind === "text" && setEditing(each.id)}
                      onBlur={(event) => {
                        if (!typing) return;
                        const words = event.currentTarget.innerText.replace(/\n$/, "");
                        setEditing(null);
                        if (words !== each.text) set(each.id, { text: words });
                      }}
                      onKeyDown={(event) => {
                        if (typing && event.key === "Escape") event.currentTarget.blur();
                      }}
                    >
                      <PieceContent piece={each} pictureUrl={pictureUrl} />
                    </div>
                  );
                }}
              >
                {guides.x.map((x) => (
                  <div key={`x${x}`} style={{ position: "absolute", left: x, top: 0, width: 1 / scale, height: design.size.h, background: "var(--color-primary)" }} />
                ))}
                {guides.y.map((y) => (
                  <div key={`y${y}`} style={{ position: "absolute", top: y, left: 0, height: 1 / scale, width: design.size.w, background: "var(--color-primary)" }} />
                ))}
              </PageView>
            </div>
          )}

          {/* What an agent changed, outlined until the owner has seen it. */}
          {scale > 0 &&
            page.pieces
              .filter((each) => touchedHere.has(each.id) && each.id !== selected)
              .map((each) => {
                const area = frameOf(each, heightOf(each));
                return (
                  <div
                    key={each.id}
                    className="pointer-events-none absolute border-2 border-dashed border-work"
                    style={{ left: frame.left + area.x * scale - 3, top: frame.top + area.y * scale - 3, width: area.w * scale + 6, height: area.h * scale + 6 }}
                  />
                );
              })}

          {wide && piece && box && editing !== piece.id && scale > 0 && (
            <>
              {piece.kind !== "line" && (
                <div
                  className={`pointer-events-none absolute border-2 ${touchedHere.has(piece.id) ? "border-dashed border-work" : "border-primary"}`}
                  style={{ left: frame.left + box.x * scale - 2, top: frame.top + box.y * scale - 2, width: box.w * scale + 4, height: box.h * scale + 4 }}
                />
              )}
              {(piece.kind === "line"
                ? ([["p1", (shown(piece) as typeof piece).x1, (shown(piece) as typeof piece).y1], ["p2", (shown(piece) as typeof piece).x2, (shown(piece) as typeof piece).y2]] as const)
                : ([["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h]] as const)
              ).map(([handle, x, y]) => (
                <span
                  key={handle}
                  className="absolute size-[11px] rounded-[2px] border-2 border-primary bg-canvas"
                  style={{ left: frame.left + x * scale - 5.5, top: frame.top + y * scale - 5.5, cursor: handle === "nw" || handle === "se" ? "nwse-resize" : handle === "ne" || handle === "sw" ? "nesw-resize" : "move" }}
                  onPointerDown={(event) => begin(event, piece, handle)}
                />
              ))}
              {!drag.current && !ask && (
                <div
                  className="pop absolute flex items-center gap-0.5 p-0.5"
                  style={{
                    left: Math.max(8, Math.min(frame.left + box.x * scale, room.w - 220)),
                    top: frame.top + box.y * scale - 46 < 6 ? frame.top + (box.y + box.h) * scale + 12 : frame.top + box.y * scale - 46,
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  {agent && <Tool label={`Ask ${agent.name}`} icon={<MessageCircle size={15} aria-hidden className="text-primary" />} onClick={() => setAsk({ pieceId: piece.id, text: "", sending: false, error: null })} />}
                  <Tool label="Make a copy" iconOnly icon={<Copy size={15} aria-hidden />} onClick={duplicate} />
                  <Tool label="Delete" iconOnly icon={<Trash2 size={15} aria-hidden />} onClick={remove} />
                </div>
              )}
            </>
          )}
        </div>

        {ask && agent && (
          <AskBox
            ask={ask}
            about={ask.pieceId ? (page.pieces.find((each) => each.id === ask.pieceId) ?? null) : null}
            whole={single ? thisOne : `slide ${pageIndex + 1}`}
            slideWord={slideWord}
            agents={agents}
            agent={agent}
            what={what}
            onAgent={setAgentId}
            onText={(text) => setAsk({ ...ask, text })}
            onSend={() => void sendAsk()}
            onClose={() => setAsk(null)}
          />
        )}

        {wide && (
          <aside aria-label="Details of what is selected" className="w-[264px] shrink-0 overflow-y-auto border-l border-line p-4">
            {piece ? (
              <PieceDetails piece={piece} design={design} slideWord={slideWord} set={(values) => set(piece.id, values)} order={(order) => act({ op: "changePieces", page: page.id, changes: [{ id: piece.id, order }] })} />
            ) : (
              <>
                <h2 className="text-[14px] font-semibold">
                  {single ? (what === "creative" ? "Creative" : "Slide") : `Slide ${pageIndex + 1} of ${design.pages.length}`}
                </h2>
                <p className="mb-4 text-[12px] text-ink-3">
                  {design.size.w} by {design.size.h}
                </p>
                <Field label="Background">
                  <Swatches design={design} value={page.background} onPick={(background) => act({ op: "changePage", page: page.id, background })} />
                </Field>
                <p className="my-4 text-[12px] text-ink-3">Click a piece to move, resize or restyle it. Double-click words to retype them.</p>
                {agent && (
                  <Button className="w-full justify-center" icon={<MessageCircle size={14} aria-hidden />} onClick={() => setAsk({ pieceId: null, text: "", sending: false, error: null })}>
                    Ask {agent.name} about {thisOne}
                  </Button>
                )}
              </>
            )}
          </aside>
        )}
      </div>

      {presenting !== null && design.pages[presenting] && (
        <Presenting design={design} index={presenting} pictureUrl={pictureUrl} onNext={() => setPresenting(presenting + 1 >= design.pages.length ? null : presenting + 1)} onLeave={() => setPresenting(null)} />
      )}
    </div>
  );
}

/** A request to an agent that is being written or has been sent. A null piece means the whole slide. */
interface Ask {
  pieceId: string | null;
  text: string;
  sending: boolean;
  error: string | null;
  sent?: { agent: string; agentId: string; sessionId: string; waiting: boolean };
}

const listed = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * Where the owner says what an agent should change. It names the piece it is
 * about, lets the owner choose which of the workspace's agents to ask, and
 * afterwards says where the request went.
 */
function AskBox({
  ask,
  about,
  whole,
  slideWord,
  agents,
  agent,
  what,
  onAgent,
  onText,
  onSend,
  onClose,
}: {
  ask: Ask;
  about: Piece | null;
  /** The slide it is about, in words: "slide 2", or "this creative" for a design with one page. */
  whole: string;
  slideWord: string;
  agents: { id: string; name: string }[];
  agent: { id: string; name: string };
  what: string;
  onAgent: (id: string) => void;
  onText: (text: string) => void;
  onSend: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div
      role="dialog"
      aria-label="Ask an agent"
      className="pop absolute top-14 right-[280px] z-10 w-[340px] p-3 max-[1099px]:right-3"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      {ask.sent ? (
        <>
          <p className="text-[13px]" role="status">
            Sent to {ask.sent.agent}. {ask.sent.waiting ? "It is in the middle of a reply, so this waits its turn." : `It is working on it, and the ${slideWord} will show what it changes.`}
          </p>
          <div className="mt-2.5 flex justify-end gap-1.5">
            <Button variant="quiet" dense onClick={() => store.openConversation(ask.sent!.agentId, ask.sent!.sessionId)}>
              Open the conversation
            </Button>
            <Button variant="primary" dense onClick={onClose}>
              OK
            </Button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSend();
          }}
        >
          <label htmlFor="design-ask" className="mb-2 block text-[13px] font-medium">
            Ask {agents.length > 1 ? "" : `${agent.name} `}about {about ? nameOf(about) : whole}
          </label>
          {agents.length > 1 && (
            <select aria-label="Which agent to ask" className={`${FIELD} mb-2 h-[30px] w-full`} value={agent.id} onChange={(event) => onAgent(event.target.value)}>
              {agents.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name}
                </option>
              ))}
            </select>
          )}
          <textarea
            id="design-ask"
            ref={box}
            rows={3}
            maxLength={4000}
            className={`${FIELD} h-auto w-full resize-none py-2`}
            placeholder="Say what should change, such as “make this shorter”"
            value={ask.text}
            onChange={(event) => onText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                onSend();
              }
            }}
          />
          {ask.error && (
            <p role="alert" className="mt-1.5 text-[12px] text-fail-ink">
              {ask.error}
            </p>
          )}
          <div className="mt-2 flex items-center gap-2">
            <span className="min-w-0 flex-1 text-[12px] leading-snug text-ink-3">It goes to {agent.name}'s conversation about these {what}.</span>
            <Button variant="quiet" dense onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" dense disabled={ask.sending || ask.text.trim() === ""} aria-busy={ask.sending}>
              Send
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function Tool({ label, icon, iconOnly = false, disabled, onClick }: { label: string; icon: React.ReactNode; iconOnly?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      disabled={disabled}
      className={`flex h-[30px] items-center gap-1.5 rounded-md text-[13px] text-ink-2 hover:bg-hover hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent ${iconOnly ? "w-[30px] justify-center" : "px-2.5"}`}
      onClick={onClick}
    >
      {icon}
      {!iconOnly && label}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3.5">
      <span className="mb-1.5 block text-[12px] text-ink-3">{label}</span>
      {children}
    </div>
  );
}

/** The design's colours as round swatches. Colour here belongs to the owner's page, not to Catervas's own look. */
function Swatches({ design, value, onPick, allowNone = false }: { design: Design; value: string | null; onPick: (colour: string) => void; allowNone?: false } | { design: Design; value: string | null; onPick: (colour: string | null) => void; allowNone: true }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {allowNone && (
        <button
          type="button"
          aria-label="None"
          title="None"
          aria-pressed={value === null}
          className={`size-[26px] rounded-full border border-line-strong bg-[linear-gradient(135deg,transparent_46%,var(--color-fail)_46%,var(--color-fail)_54%,transparent_54%)] ${value === null ? "outline-2 outline-offset-2 outline-primary" : ""}`}
          style={{ outlineStyle: value === null ? "solid" : undefined }}
          onClick={() => (onPick as (colour: string | null) => void)(null)}
        />
      )}
      {design.colours.map((colour) => {
        const on = value?.toLowerCase() === colour.value.toLowerCase();
        return (
          <button
            key={colour.name}
            type="button"
            aria-label={colour.name}
            title={colour.name}
            aria-pressed={on}
            className={`size-[26px] rounded-full border border-line-strong ${on ? "outline-2 outline-offset-2 outline-primary" : ""}`}
            style={{ background: colour.value, outlineStyle: on ? "solid" : undefined }}
            onClick={() => onPick(colour.value)}
          />
        );
      })}
      <label className="relative size-[26px] cursor-pointer overflow-hidden rounded-full border border-line-strong text-center text-[15px] leading-6 text-ink-3" title="Another colour">
        +
        <input type="color" aria-label="Another colour" className="absolute inset-0 cursor-pointer opacity-0" value={value ?? "#000000"} onChange={(event) => onPick(event.target.value.toUpperCase())} />
      </label>
    </div>
  );
}

function Choice<T extends string | number>({ value, options, onPick }: { value: T; options: readonly (readonly [T, string])[]; onPick: (value: T) => void }) {
  return (
    <div className="flex overflow-hidden rounded-md border border-line-mid">
      {options.map(([each, words]) => (
        <button
          key={String(each)}
          type="button"
          aria-pressed={each === value}
          className={`h-7 flex-1 border-line-mid text-[13px] not-first:border-l ${each === value ? "bg-active font-medium text-ink" : "text-ink-2 hover:bg-hover"}`}
          onClick={() => onPick(each)}
        >
          {words}
        </button>
      ))}
    </div>
  );
}

/** A number that is kept when the box is left or Enter is pressed, so half-typed numbers are never saved. */
function NumberBox({ label, value, min, onSet }: { label: string; value: number; min?: number; onSet: (value: number) => void }) {
  const [text, setText] = useState(String(Math.round(value * 100) / 100));
  useEffect(() => setText(String(Math.round(value * 100) / 100)), [value]);
  const keep = () => {
    const number = Number(text);
    if (text.trim() === "" || !Number.isFinite(number) || number === value) return setText(String(Math.round(value * 100) / 100));
    onSet(min === undefined ? number : Math.max(min, number));
  };
  return (
    <label className="flex min-w-0 items-center gap-1.5 text-[12px] text-ink-3">
      <span className="shrink-0">{label}</span>
      <input
        inputMode="decimal"
        className={`${FIELD} tabular h-[30px] min-w-0 flex-1 px-2`}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={keep}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
    </label>
  );
}

const GROUPS = [
  ["catervas", "Catervas's own"],
  ["more", "More typefaces"],
  ["safe", "Safe for PowerPoint"],
] as const;

function PieceDetails({
  piece,
  design,
  set,
  order,
  slideWord,
}: {
  piece: Piece;
  design: Design;
  set: (values: Record<string, unknown>) => void;
  order: (order: "forward" | "backward") => void;
  slideWord: string;
}) {
  return (
    <>
      <h2 className="text-[14px] font-semibold">{piece.kind === "text" ? "Text" : piece.kind === "shape" ? (piece.shape === "ellipse" ? "Ellipse" : "Box") : piece.kind === "line" ? "Line" : "Picture"}</h2>
      <p className="mb-4 truncate text-[12px] text-ink-3">{piece.kind === "text" ? nameOf(piece) : `Selected on this ${slideWord}`}</p>
      {piece.kind === "text" && (
        <>
          <Field label="Typeface">
            <select aria-label="Typeface" className={`${FIELD} h-[30px] w-full`} value={piece.font} onChange={(event) => set({ font: event.target.value as TypefaceId })}>
              {GROUPS.map(([group, label]) => (
                <optgroup key={group} label={label}>
                  {(Object.keys(TYPEFACES) as TypefaceId[])
                    .filter((id) => TYPEFACES[id].group === group)
                    .map((id) => (
                      <option key={id} value={id}>
                        {TYPEFACES[id].name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <div className="mb-3.5 grid grid-cols-2 gap-2">
            <NumberBox label="Size" value={piece.size} min={4} onSet={(size) => set({ size })} />
            <NumberBox label="Lines" value={piece.lineHeight} min={0.7} onSet={(lineHeight) => set({ lineHeight: Math.min(3, lineHeight) })} />
          </div>
          <Field label="Weight">
            <Choice value={piece.weight} options={[[400, "Regular"], [500, "Medium"], [700, "Bold"]] as const} onPick={(weight) => set({ weight })} />
          </Field>
          <Field label="Line up">
            <Choice value={piece.align} options={[["left", "Left"], ["center", "Centre"], ["right", "Right"]] as const} onPick={(align) => set({ align })} />
          </Field>
          <Field label="Colour">
            <Swatches design={design} value={piece.color} onPick={(color) => set({ color })} />
          </Field>
        </>
      )}
      {piece.kind === "shape" && (
        <>
          <Field label="Fill">
            <Swatches design={design} value={piece.fill} allowNone onPick={(fill) => set({ fill })} />
          </Field>
          <Field label="Border">
            <Swatches design={design} value={piece.border} allowNone onPick={(border) => set({ border, borderWidth: border === null ? 0 : Math.max(piece.borderWidth, 4) })} />
          </Field>
          <div className="mb-3.5 grid grid-cols-2 gap-2">
            <NumberBox label="Border" value={piece.borderWidth} min={0} onSet={(borderWidth) => set({ borderWidth })} />
            {piece.shape === "box" && <NumberBox label="Corners" value={piece.radius} min={0} onSet={(radius) => set({ radius })} />}
          </div>
        </>
      )}
      {piece.kind === "line" && (
        <>
          <Field label="Colour">
            <Swatches design={design} value={piece.color} onPick={(color) => set({ color })} />
          </Field>
          <div className="mb-3.5 grid grid-cols-2 gap-2">
            <NumberBox label="Thick" value={piece.thickness} min={1} onSet={(thickness) => set({ thickness })} />
          </div>
        </>
      )}
      {piece.kind === "picture" && (
        <>
          <Field label="How it sits in its box">
            <Choice value={piece.fit} options={[["fill", "Fills it"], ["fit", "Fits inside"]] as const} onPick={(fit) => set({ fit })} />
          </Field>
          <div className="mb-3.5 grid grid-cols-2 gap-2">
            <NumberBox label="Corners" value={piece.radius} min={0} onSet={(radius) => set({ radius })} />
          </div>
        </>
      )}
      <Field label="Place and size">
        {piece.kind === "line" ? (
          <div className="grid grid-cols-2 gap-2">
            <NumberBox label="X1" value={piece.x1} onSet={(x1) => set({ x1 })} />
            <NumberBox label="Y1" value={piece.y1} onSet={(y1) => set({ y1 })} />
            <NumberBox label="X2" value={piece.x2} onSet={(x2) => set({ x2 })} />
            <NumberBox label="Y2" value={piece.y2} onSet={(y2) => set({ y2 })} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <NumberBox label="X" value={piece.x} onSet={(x) => set({ x })} />
            <NumberBox label="Y" value={piece.y} onSet={(y) => set({ y })} />
            <NumberBox label="W" value={piece.w} min={1} onSet={(w) => set({ w })} />
            {piece.kind !== "text" && <NumberBox label="H" value={piece.h} min={1} onSet={(h) => set({ h })} />}
          </div>
        )}
      </Field>
      <Field label="Order">
        <div className="flex gap-2">
          <Button dense className="flex-1 justify-center" icon={<BringToFront size={14} aria-hidden />} onClick={() => order("forward")}>
            Forward
          </Button>
          <Button dense className="flex-1 justify-center" icon={<SendToBack size={14} aria-hidden />} onClick={() => order("backward")}>
            Back
          </Button>
        </div>
      </Field>
    </>
  );
}

/** One page filling the screen. A click or the right arrow goes on; Escape leaves. */
function Presenting({ design, index, pictureUrl, onNext, onLeave }: { design: Design; index: number; pictureUrl: (fileId: string) => string; onNext: () => void; onLeave: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const element = holder.current;
    // Taking the whole screen is asked for and not insisted on: some browsers refuse it.
    void element?.requestFullscreen?.().catch(() => undefined);
    const measure = () => setRoom({ w: window.innerWidth, h: window.innerHeight });
    const left = () => {
      if (!document.fullscreenElement) onLeave();
    };
    window.addEventListener("resize", measure);
    document.addEventListener("fullscreenchange", left);
    return () => {
      window.removeEventListener("resize", measure);
      document.removeEventListener("fullscreenchange", left);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);
  const scale = Math.min(room.w / design.size.w, room.h / design.size.h);
  return (
    <div ref={holder} role="dialog" aria-label={design.pages.length === 1 ? "Presenting" : `Presenting, slide ${index + 1} of ${design.pages.length}`} className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black" onClick={onNext}>
      <PageView page={design.pages[index]!} size={design.size} scale={scale} pictureUrl={pictureUrl} />
    </div>
  );
}
