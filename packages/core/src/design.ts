import { z } from "zod";
import { LETTER_WIDTHS } from "./design-widths.js";

/**
 * A workspace's design: slides, or a creative such as an advert. It is one or
 * more pages of a fixed size, and each page holds pieces (text boxes, shapes,
 * lines and pictures), each with a place, a size and a style. Every page and
 * piece has an id of its own, so a change names what it changes and never
 * depends on where something sits in a list. That is what lets an agent change
 * one piece while the owner changes another.
 *
 * This file holds what a design is made of, the changes that can be made to
 * one, the ready-made layouts, and the check of what looks wrong on a page.
 * The daemon and the dashboard both use it, so they always agree.
 */

export const DESIGN_LIMITS = {
  pages: 200,
  pieces: 300,
  text: 20_000,
  colours: 12,
  minSide: 100,
  maxSide: 8000,
} as const;

/** The ready-made page sizes. One unit is one pixel when a page is exported at full size. */
export const DESIGN_SIZES = {
  slide: { name: "Slide", w: 1920, h: 1080 },
  square: { name: "Square post", w: 1080, h: 1080 },
  portrait: { name: "Portrait post", w: 1080, h: 1350 },
  story: { name: "Story", w: 1080, h: 1920 },
  a4: { name: "A4 page", w: 1240, h: 1754 },
} as const;
export type DesignSizeName = keyof typeof DESIGN_SIZES;

/**
 * The typefaces a design can use. Catervas carries every one, so a page looks the
 * same everywhere and nothing is fetched from another machine. The last three
 * are named after typefaces every computer with Office has; Catervas draws them
 * with stand-ins of exactly the same letter widths, which `css` names, and a
 * PowerPoint file is given the name in `office`.
 */
export const TYPEFACES = {
  "space-grotesk": { name: "Space Grotesk", css: '"Space Grotesk Variable"', group: "catervas", office: "Space Grotesk" },
  geist: { name: "Geist", css: '"Geist Variable"', group: "catervas", office: "Geist" },
  "geist-mono": { name: "Geist Mono", css: '"Geist Mono Variable"', group: "catervas", office: "Geist Mono" },
  inter: { name: "Inter", css: '"Inter Variable"', group: "more", office: "Inter" },
  "source-serif": { name: "Source Serif", css: '"Source Serif 4 Variable"', group: "more", office: "Source Serif 4" },
  playfair: { name: "Playfair Display", css: '"Playfair Display Variable"', group: "more", office: "Playfair Display" },
  "dm-sans": { name: "DM Sans", css: '"DM Sans Variable"', group: "more", office: "DM Sans" },
  fraunces: { name: "Fraunces", css: '"Fraunces Variable"', group: "more", office: "Fraunces" },
  archivo: { name: "Archivo", css: '"Archivo Variable"', group: "more", office: "Archivo" },
  "jetbrains-mono": { name: "JetBrains Mono", css: '"JetBrains Mono Variable"', group: "more", office: "JetBrains Mono" },
  arial: { name: "Arial", css: '"Arimo"', group: "safe", office: "Arial" },
  times: { name: "Times New Roman", css: '"Tinos"', group: "safe", office: "Times New Roman" },
  courier: { name: "Courier New", css: '"Cousine"', group: "safe", office: "Courier New" },
} as const satisfies Record<string, { name: string; css: string; group: "catervas" | "more" | "safe"; office: string }>;
export type TypefaceId = keyof typeof TYPEFACES;
export const TYPEFACE_IDS = Object.keys(TYPEFACES) as [TypefaceId, ...TypefaceId[]];

const Id = z.string().min(1).max(64);
/** A colour as six hexadecimal digits, such as #0C0E10. */
export const Colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "A colour is written as # and six digits, such as #0C0E10.");
const Place = z.number().finite().min(-20_000).max(20_000);
const Extent = z.number().finite().min(1).max(20_000);

export const TextPiece = z.object({
  id: Id,
  kind: z.literal("text"),
  x: Place,
  y: Place,
  /** A text box has a width and no height: it is as tall as its words. */
  w: Extent,
  // Marks that no one can see or type, apart from the tab and the line break, are left out: an exported file cannot hold them.
  text: z.string().max(DESIGN_LIMITS.text).transform((words) => words.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")),
  font: z.enum(TYPEFACE_IDS).default("geist"),
  size: z.number().finite().min(4).max(2000).default(40),
  weight: z.union([z.literal(400), z.literal(500), z.literal(700)]).default(400),
  color: Colour.default("#0C0E10"),
  align: z.enum(["left", "center", "right"]).default("left"),
  /** The height of a line, as a multiple of the type size. */
  lineHeight: z.number().finite().min(0.7).max(3).default(1.25),
});
export type TextPiece = z.infer<typeof TextPiece>;

export const ShapePiece = z.object({
  id: Id,
  kind: z.literal("shape"),
  x: Place,
  y: Place,
  w: Extent,
  h: Extent,
  shape: z.enum(["box", "ellipse"]).default("box"),
  /** Null for a shape that is only an outline. */
  fill: Colour.nullable().default("#697C70"),
  border: Colour.nullable().default(null),
  borderWidth: z.number().finite().min(0).max(200).default(0),
  radius: z.number().finite().min(0).max(4000).default(0),
});
export type ShapePiece = z.infer<typeof ShapePiece>;

/** A line holds its two ends, so that it can run in any direction. */
export const LinePiece = z.object({
  id: Id,
  kind: z.literal("line"),
  x1: Place,
  y1: Place,
  x2: Place,
  y2: Place,
  color: Colour.default("#0C0E10"),
  thickness: z.number().finite().min(1).max(200).default(3),
});
export type LinePiece = z.infer<typeof LinePiece>;

export const PicturePiece = z.object({
  id: Id,
  kind: z.literal("picture"),
  x: Place,
  y: Place,
  w: Extent,
  h: Extent,
  /** The id of a picture kept in the workspace's files. */
  file: Id,
  /** Whether the picture covers its box, cut where it must be, or sits whole inside it. */
  fit: z.enum(["fill", "fit"]).default("fill"),
  radius: z.number().finite().min(0).max(4000).default(0),
});
export type PicturePiece = z.infer<typeof PicturePiece>;

export const Piece = z.discriminatedUnion("kind", [TextPiece, ShapePiece, LinePiece, PicturePiece]);
export type Piece = z.infer<typeof Piece>;
export type PieceKind = Piece["kind"];

export const DesignPage = z.object({
  id: Id,
  background: Colour.default("#E6E4DF"),
  /** In the order they are stacked, the last one on top. */
  pieces: z.array(Piece).max(DESIGN_LIMITS.pieces).default([]),
});
export type DesignPage = z.infer<typeof DesignPage>;

const Side = z.number().int().min(DESIGN_LIMITS.minSide).max(DESIGN_LIMITS.maxSide);
export const DesignSize = z.object({ w: Side, h: Side });
export type DesignSize = z.infer<typeof DesignSize>;

export const NamedColour = z.object({ name: z.string().trim().min(1).max(40), value: Colour });
export type NamedColour = z.infer<typeof NamedColour>;

/**
 * What an agent last changed, kept with the design so that the owner can see
 * it and put it back, also after the page is opened again. `undo` holds the
 * changes that put it back, the newest first. Several changes an agent makes
 * one after another are gathered into one.
 */
export const AgentChange = z.object({
  by: z.string().max(200),
  at: z.number(),
  pageId: Id.nullable(),
  pieceIds: z.array(Id).max(2000),
  undo: z.array(z.unknown()).max(500),
});
export type AgentChange = z.infer<typeof AgentChange>;

export const Design = z.object({
  /** Whether it was made as slides or as a creative. It decides only what Catervas calls it and its icon. */
  as: z.enum(["slides", "creative"]),
  size: DesignSize,
  /** The colours the editor offers as swatches. A piece stores the colour itself, not its name. */
  colours: z.array(NamedColour).max(DESIGN_LIMITS.colours),
  pages: z.array(DesignPage).min(1).max(DESIGN_LIMITS.pages),
  agentChange: AgentChange.optional(),
});
export type Design = z.infer<typeof Design>;

/** Catervas's own palette, which a new design starts with. */
export const DEFAULT_COLOURS: NamedColour[] = [
  { name: "Ink", value: "#0C0E10" },
  { name: "Graphite", value: "#161A1E" },
  { name: "Steel", value: "#303840" },
  { name: "Ash", value: "#89939B" },
  { name: "Bone", value: "#E6E4DF" },
  { name: "Sage", value: "#697C70" },
  { name: "Light sage", value: "#8FA396" },
  { name: "White", value: "#FFFFFF" },
];

/** A refusal with a sentence fit to show a person or an agent. */
export class DesignError extends Error {}

function sentence(error: z.ZodError): string {
  const issue = error.issues[0]!;
  const where = issue.path.length > 0 ? `"${issue.path.join(".")}": ` : "";
  return `${where}${issue.message}`;
}

/** What is kept for a design, or null when it is not one Catervas can open. */
export function parseDesign(content: unknown): Design | null {
  const parsed = Design.safeParse(content);
  return parsed.success ? parsed.data : null;
}

let counter = 0;
/** An id for a new page or piece. Short, and never the same twice in one design. */
export function designId(prefix: "pg" | "pc", taken: ReadonlySet<string> = new Set()): string {
  for (;;) {
    const id = `${prefix}_${(Date.now() % 46656).toString(36)}${(counter++ % 1296).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
    if (!taken.has(id)) return id;
  }
}

function idsOf(design: Design): Set<string> {
  const ids = new Set<string>();
  for (const page of design.pages) {
    ids.add(page.id);
    for (const piece of page.pieces) ids.add(piece.id);
  }
  return ids;
}

/** A page size from one of the ready-made names, or from a width and height. */
export function sizeFrom(input: { size?: string; width?: number; height?: number }, fallback: DesignSizeName): DesignSize {
  if (input.width !== undefined || input.height !== undefined) {
    const parsed = DesignSize.safeParse({ w: input.width, h: input.height });
    if (!parsed.success) {
      throw new DesignError(
        `A slide's width and height are whole numbers from ${DESIGN_LIMITS.minSide} to ${DESIGN_LIMITS.maxSide}, and both are needed.`,
      );
    }
    return parsed.data;
  }
  const name = (input.size ?? fallback).toLowerCase().replace(/[^a-z0-9]/g, "");
  const found = (Object.keys(DESIGN_SIZES) as DesignSizeName[]).find(
    (key) => key === name || DESIGN_SIZES[key].name.toLowerCase().replace(/[^a-z0-9]/g, "") === name,
  );
  if (!found) {
    throw new DesignError(
      `There is no size named "${input.size}". The sizes are ${Object.keys(DESIGN_SIZES).join(", ")}, or give a width and a height.`,
    );
  }
  return { w: DESIGN_SIZES[found].w, h: DESIGN_SIZES[found].h };
}

/** A new design with one empty page. */
export function newDesign(as: Design["as"], size: DesignSize): Design {
  return { as, size, colours: DEFAULT_COLOURS.map((colour) => ({ ...colour })), pages: [{ id: designId("pg"), background: "#E6E4DF", pieces: [] }] };
}

// ---------------------------------------------------------------------------
// Changes. The agents' tools and the dashboard make the same small changes,
// and each is applied to the newest version of the design.

/** A piece as someone gives it: its kind and what they chose to set. The rest is filled in. */
export type PieceInput = { kind: PieceKind; id?: string } & Record<string, unknown>;

export type PieceOrder = "front" | "back" | "forward" | "backward";

export type DesignChange =
  | { op: "addPage"; background?: string; pieces?: PieceInput[]; at?: number; id?: string }
  | { op: "changePage"; page: string; background?: string; to?: number }
  | { op: "copyPage"; page: string }
  | { op: "deletePage"; page: string }
  /** `at` gives, for each piece, where in the stack it goes, counted from the bottom; without it the pieces go on top. */
  | { op: "addPieces"; page: string; pieces: PieceInput[]; at?: number[] }
  /** `toIndex` puts a piece at an exact place in the stack, which is how a change of order is undone. */
  | { op: "changePieces"; page: string; changes: { id: string; set?: Record<string, unknown>; order?: PieceOrder; toIndex?: number }[] }
  | { op: "deletePieces"; page: string; ids: string[] }
  | { op: "setColours"; colours: NamedColour[] };

function findPage(design: Design, page: string): number {
  // A page can be named by its id or by its number, counted from 1, as a person would.
  let index = design.pages.findIndex((each) => each.id === page);
  if (index < 0 && /^\d+$/.test(page)) index = Number(page) - 1;
  if (index < 0 || index >= design.pages.length) {
    throw new DesignError(`There is no slide "${page}". This design has ${design.pages.length === 1 ? "one slide" : `${design.pages.length} slides`}.`);
  }
  return index;
}

function makePiece(input: PieceInput, taken: Set<string>): Piece {
  if (typeof input !== "object" || input === null || !("kind" in input)) {
    throw new DesignError('Each piece needs a kind: "text", "shape", "line" or "picture".');
  }
  const id = typeof input.id === "string" && input.id !== "" && !taken.has(input.id) ? input.id : designId("pc", taken);
  const parsed = Piece.safeParse({ ...input, id });
  if (!parsed.success) throw new DesignError(`A ${String(input.kind)} piece could not be made. ${sentence(parsed.error)}`);
  taken.add(id);
  return parsed.data;
}

function reorder<T>(list: T[], from: number, order: PieceOrder): void {
  const [piece] = list.splice(from, 1);
  const to = order === "front" ? list.length : order === "back" ? 0 : order === "forward" ? Math.min(list.length, from + 1) : Math.max(0, from - 1);
  list.splice(to, 0, piece!);
}

/** What a change did, for telling whoever made it and for showing it on screen. */
export interface ChangeResult {
  design: Design;
  /** The page the change was made on, if it still exists. */
  pageId: string | null;
  /** The pieces that were added or changed. */
  pieceIds: string[];
}

/** Make one change to a design. The design given is left as it was. */
export function applyChange(before: Design, change: DesignChange): ChangeResult {
  const design = structuredClone(before);
  const taken = idsOf(design);
  switch (change.op) {
    case "addPage": {
      if (design.pages.length >= DESIGN_LIMITS.pages) throw new DesignError(`A design can have up to ${DESIGN_LIMITS.pages} slides.`);
      const id = change.id && !taken.has(change.id) ? change.id : designId("pg", taken);
      taken.add(id);
      const background = Colour.safeParse(change.background ?? design.pages.at(-1)?.background ?? "#E6E4DF");
      if (!background.success) throw new DesignError(`The background is not a colour. ${sentence(background.error)}`);
      if ((change.pieces?.length ?? 0) > DESIGN_LIMITS.pieces) throw new DesignError(`A slide can hold up to ${DESIGN_LIMITS.pieces} pieces.`);
      const pieces = (change.pieces ?? []).map((piece) => makePiece(piece, taken));
      const at = change.at === undefined ? design.pages.length : Math.min(design.pages.length, Math.max(0, Math.round(change.at)));
      design.pages.splice(at, 0, { id, background: background.data, pieces });
      return { design, pageId: id, pieceIds: pieces.map((piece) => piece.id) };
    }
    case "changePage": {
      const index = findPage(design, change.page);
      const page = design.pages[index]!;
      if (change.background !== undefined) {
        const background = Colour.safeParse(change.background);
        if (!background.success) throw new DesignError(`The background is not a colour. ${sentence(background.error)}`);
        page.background = background.data;
      }
      if (change.to !== undefined) {
        design.pages.splice(index, 1);
        design.pages.splice(Math.min(design.pages.length, Math.max(0, Math.round(change.to))), 0, page);
      }
      return { design, pageId: page.id, pieceIds: [] };
    }
    case "copyPage": {
      if (design.pages.length >= DESIGN_LIMITS.pages) throw new DesignError(`A design can have up to ${DESIGN_LIMITS.pages} slides.`);
      const index = findPage(design, change.page);
      const copy = structuredClone(design.pages[index]!);
      copy.id = designId("pg", taken);
      taken.add(copy.id);
      for (const piece of copy.pieces) {
        piece.id = designId("pc", taken);
        taken.add(piece.id);
      }
      design.pages.splice(index + 1, 0, copy);
      return { design, pageId: copy.id, pieceIds: copy.pieces.map((piece) => piece.id) };
    }
    case "deletePage": {
      const index = findPage(design, change.page);
      if (design.pages.length === 1) throw new DesignError("A design keeps at least one slide, so its only slide cannot be deleted.");
      design.pages.splice(index, 1);
      return { design, pageId: null, pieceIds: [] };
    }
    case "addPieces": {
      const page = design.pages[findPage(design, change.page)]!;
      if (page.pieces.length + change.pieces.length > DESIGN_LIMITS.pieces) {
        throw new DesignError(`A slide can hold up to ${DESIGN_LIMITS.pieces} pieces.`);
      }
      const made = change.pieces.map((piece) => makePiece(piece, taken));
      made.forEach((piece, index) => {
        const where = change.at?.[index];
        if (typeof where === "number") page.pieces.splice(Math.min(page.pieces.length, Math.max(0, Math.round(where))), 0, piece);
        else page.pieces.push(piece);
      });
      return { design, pageId: page.id, pieceIds: made.map((piece) => piece.id) };
    }
    case "changePieces": {
      const page = design.pages[findPage(design, change.page)]!;
      for (const each of change.changes) {
        const index = page.pieces.findIndex((piece) => piece.id === each.id);
        if (index < 0) throw new DesignError(`There is no piece with the id "${each.id}" on that slide.`);
        const piece = page.pieces[index]!;
        if (each.set) {
          const { id: _id, kind: _kind, ...set } = each.set;
          const parsed = Piece.safeParse({ ...piece, ...set });
          if (!parsed.success) throw new DesignError(`The ${piece.kind} piece "${piece.id}" could not be changed. ${sentence(parsed.error)}`);
          page.pieces[index] = parsed.data;
        }
        if (each.order) reorder(page.pieces, index, each.order);
        if (typeof each.toIndex === "number") {
          const from = page.pieces.findIndex((one) => one.id === each.id);
          const [moved] = page.pieces.splice(from, 1);
          page.pieces.splice(Math.min(page.pieces.length, Math.max(0, Math.round(each.toIndex))), 0, moved!);
        }
      }
      return { design, pageId: page.id, pieceIds: change.changes.map((each) => each.id) };
    }
    case "deletePieces": {
      const page = design.pages[findPage(design, change.page)]!;
      for (const id of change.ids) {
        if (!page.pieces.some((piece) => piece.id === id)) throw new DesignError(`There is no piece with the id "${id}" on that slide.`);
      }
      page.pieces = page.pieces.filter((piece) => !change.ids.includes(piece.id));
      return { design, pageId: page.id, pieceIds: [] };
    }
    case "setColours": {
      const parsed = z.array(NamedColour).max(DESIGN_LIMITS.colours).safeParse(change.colours);
      if (!parsed.success) throw new DesignError(`Those colours could not be kept. ${sentence(parsed.error)}`);
      design.colours = parsed.data;
      return { design, pageId: null, pieceIds: [] };
    }
  }
}

/**
 * The changes that put back what a change is about to alter, worked out from
 * the design as it is before the change. Undo sends them. When the change
 * made new pages or pieces without naming their ids, `made` says which.
 */
export function inverseOf(design: Design, change: DesignChange, made?: Pick<ChangeResult, "pageId" | "pieceIds">): DesignChange[] {
  const pageAt = (page: string) => {
    const index = design.pages.findIndex((each) => each.id === page);
    return index < 0 && /^\d+$/.test(page) ? Number(page) - 1 : index;
  };
  switch (change.op) {
    case "addPieces": {
      const page = design.pages[pageAt(change.page)];
      const ids = made?.pieceIds ?? change.pieces.map((piece) => piece.id).filter((id): id is string => typeof id === "string");
      return page && ids.length > 0 ? [{ op: "deletePieces", page: page.id, ids }] : [];
    }
    case "deletePieces": {
      const page = design.pages[pageAt(change.page)];
      if (!page) return [];
      // Each piece goes back where it was in the stack, the lowest first, so the ones above it find their places too.
      const gone = page.pieces.map((piece, index) => ({ piece, index })).filter(({ piece }) => change.ids.includes(piece.id));
      return [{ op: "addPieces", page: page.id, pieces: gone.map(({ piece }) => piece), at: gone.map(({ index }) => index) }];
    }
    case "changePieces": {
      const page = design.pages[pageAt(change.page)];
      if (!page) return [];
      const back = change.changes.map((each) => {
        const piece = page.pieces.find((one) => one.id === each.id) as Record<string, unknown> | undefined;
        const set: Record<string, unknown> = {};
        for (const key of Object.keys(each.set ?? {})) set[key] = piece?.[key];
        // A piece that was moved in the stack goes back to the exact place it had.
        const moved = each.order !== undefined || each.toIndex !== undefined;
        const index = page.pieces.findIndex((one) => one.id === each.id);
        return { id: each.id, set, ...(moved && index >= 0 && { toIndex: index }) };
      });
      return [{ op: "changePieces", page: page.id, changes: back.reverse() }];
    }
    case "addPage":
    case "copyPage": {
      const id = made?.pageId ?? (change.op === "addPage" ? change.id : undefined);
      return id ? [{ op: "deletePage", page: id }] : [];
    }
    case "deletePage": {
      const index = pageAt(change.page);
      const page = design.pages[index];
      return page ? [{ op: "addPage", id: page.id, background: page.background, pieces: page.pieces, at: index }] : [];
    }
    case "changePage": {
      const index = pageAt(change.page);
      const page = design.pages[index];
      if (!page) return [];
      return [{ op: "changePage", page: page.id, background: change.background === undefined ? undefined : page.background, to: change.to === undefined ? undefined : index }];
    }
    case "setColours":
      return [{ op: "setColours", colours: design.colours }];
  }
}

// ---------------------------------------------------------------------------
// How tall a text box is. The browser decides this when it draws the words;
// the daemon has no browser, so it works it out from the width of each letter.

function letterWidth(font: TypefaceId, weight: number, code: number): number {
  const table = LETTER_WIDTHS[font]!;
  if (code < 32 || code > 126) {
    // Outside the plain Latin letters: wide scripts take about a full square, the rest about a middling letter.
    return code >= 0x2e80 ? 1000 : 560;
  }
  const regular = table.regular[code - 32]!;
  const bold = table.bold[code - 32]!;
  // Medium sits a third of the way from regular to bold.
  return weight >= 700 ? bold : weight >= 500 ? regular + (bold - regular) / 3 : regular;
}

function wordWidth(word: string, piece: TextPiece): number {
  let units = 0;
  for (const letter of word) units += letterWidth(piece.font, piece.weight, letter.codePointAt(0)!);
  return (units / 1000) * piece.size;
}

/** The lines a text box's words take, broken the way a browser breaks them. */
export function textLines(piece: TextPiece): string[] {
  const lines: string[] = [];
  const space = wordWidth(" ", piece);
  for (const paragraph of piece.text.split("\n")) {
    let line = "";
    let width = 0;
    for (const word of paragraph.split(" ")) {
      let rest = word;
      let restWidth = wordWidth(rest, piece);
      const joined = line === "" ? restWidth : width + space + restWidth;
      if (line !== "" && joined > piece.w) {
        lines.push(line);
        line = "";
        width = 0;
      }
      // A word wider than the box is cut where the box ends.
      while (restWidth > piece.w && [...rest].length > 1) {
        let cut = "";
        let cutWidth = 0;
        for (const letter of rest) {
          const next = wordWidth(letter, piece);
          if (cut !== "" && cutWidth + next > piece.w) break;
          cut += letter;
          cutWidth += next;
        }
        lines.push(cut);
        rest = rest.slice(cut.length);
        restWidth = wordWidth(rest, piece);
      }
      width = line === "" ? restWidth : width + space + restWidth;
      line = line === "" ? rest : `${line} ${rest}`;
    }
    lines.push(line);
  }
  return lines;
}

/** How tall a text box is, in units. */
export function textHeight(piece: TextPiece): number {
  return Math.ceil(textLines(piece).length * piece.size * piece.lineHeight);
}

export interface PieceBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The space a piece takes on its page. */
export function boxOf(piece: Piece): PieceBox {
  if (piece.kind === "text") return { x: piece.x, y: piece.y, w: piece.w, h: textHeight(piece) };
  if (piece.kind === "line") {
    const half = piece.thickness / 2;
    return {
      x: Math.min(piece.x1, piece.x2) - half,
      y: Math.min(piece.y1, piece.y2) - half,
      w: Math.abs(piece.x2 - piece.x1) + piece.thickness,
      h: Math.abs(piece.y2 - piece.y1) + piece.thickness,
    };
  }
  return { x: piece.x, y: piece.y, w: piece.w, h: piece.h };
}

function luminance(colour: string): number {
  const channel = (at: number) => {
    const value = parseInt(colour.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** How strongly two colours differ, from 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const inside = (inner: PieceBox, outer: PieceBox) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
const overlap = (a: PieceBox, b: PieceBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function called(piece: Piece): string {
  if (piece.kind !== "text") return `The ${piece.kind} "${piece.id}"`;
  const words = piece.text.replace(/\s+/g, " ").trim();
  return `The text "${words.length > 32 ? `${words.slice(0, 32)}…` : words}" (${piece.id})`;
}

/**
 * What looks wrong on a page, in sentences an agent can act on without seeing
 * the page: a piece hanging over the edge, words running into another text
 * box, type too small to read, and words too close in colour to what is
 * behind them.
 */
export function pageWarnings(page: DesignPage, size: DesignSize): string[] {
  const warnings: string[] = [];
  const whole: PieceBox = { x: 0, y: 0, w: size.w, h: size.h };
  const boxes = page.pieces.map(boxOf);
  // Readable type is about a seventieth of the page's shorter side: 16 on a slide, read from across a room.
  const smallest = Math.round(Math.min(size.w, size.h) / 68);
  page.pieces.forEach((piece, index) => {
    const box = boxes[index]!;
    // A slim overhang is how a picture or a band is run off the edge on purpose, so only text and plain overflow are reported.
    if (!overlap(box, whole)) {
      warnings.push(`${called(piece)} is wholly outside the slide, so it will not be seen.`);
    } else if (piece.kind === "text" && !inside(box, whole)) {
      const over = Math.round(Math.max(box.x + box.w - size.w, box.y + box.h - size.h, -box.x, -box.y));
      warnings.push(`${called(piece)} runs ${over} units over the slide's edge. Move it, make it narrower or shorter, or make the type smaller.`);
    }
    if (piece.kind !== "text") return;
    if (piece.text.trim() === "") return;
    if (piece.size < smallest) {
      warnings.push(`${called(piece)} is set at size ${piece.size}, which is hard to read on this slide. Use ${smallest} or more.`);
    }
    for (let other = 0; other < page.pieces.length; other++) {
      const neighbour = page.pieces[other]!;
      if (other <= index || neighbour.kind !== "text" || neighbour.text.trim() === "") continue;
      if (overlap(box, boxes[other]!)) warnings.push(`${called(piece)} runs into ${called(neighbour).replace(/^The/, "the")}. It is ${box.h} units tall.`);
    }
    // What is behind the words: the topmost filled shape under their middle, or the page.
    const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    let behind: string | null = page.background;
    for (let under = 0; under < index; under++) {
      const below = page.pieces[under]!;
      const area = boxes[under]!;
      if (middle.x < area.x || middle.x > area.x + area.w || middle.y < area.y || middle.y > area.y + area.h) continue;
      if (below.kind === "shape" && below.fill) behind = below.fill;
      // Over a picture nobody can say what colour is behind the words.
      if (below.kind === "picture") behind = null;
    }
    if (behind && contrast(piece.color, behind) < 3) {
      warnings.push(`${called(piece)} is ${piece.color} on ${behind}, which is too alike to read. Choose a colour that differs more.`);
    }
  });
  return warnings;
}

// ---------------------------------------------------------------------------
// Layouts: ready-made arrangements with named places. Whoever asks gives the
// words, and Catervas sets places, sizes and margins for the page's size.

export const LAYOUTS = {
  title: { name: "Title", help: "One large line and a line below", places: ["title", "subtitle"] },
  statement: { name: "Statement", help: "One sentence, large", places: ["text"] },
  text: { name: "Heading and text", help: "A heading over a paragraph", places: ["heading", "text"] },
  columns: { name: "Three columns", help: "A heading over three short columns", places: ["heading", "columns"] },
  picture: { name: "Picture and text", help: "A picture beside a heading and a paragraph", places: ["heading", "text", "picture"] },
  blank: { name: "Blank", help: "An empty slide", places: [] },
} as const;
export type LayoutName = keyof typeof LAYOUTS;

export interface LayoutWords {
  title?: string;
  subtitle?: string;
  heading?: string;
  text?: string;
  /** For the three columns: each one's heading and words. */
  columns?: { heading?: string; text?: string }[];
  /** For the picture layout: the id of a picture in the workspace's files. */
  picture?: string;
}

/** The pieces a layout makes on a page of this size and background. They are ordinary pieces afterwards. */
export function layoutPieces(layout: LayoutName, words: LayoutWords, size: DesignSize, background: string): PieceInput[] {
  const dark = luminance(background) < 0.3;
  const strong = dark ? "#E6E4DF" : "#0C0E10";
  const soft = dark ? "#B5B8B9" : "#303840";
  const short = Math.min(size.w, size.h);
  // Margins and type sizes follow the page: a sixteenth of the width at the sides, type as a share of the shorter side.
  const margin = Math.round(size.w / 16);
  const wide = size.w - margin * 2;
  const type = (share: number) => Math.round(short * share);
  const heading = (text: string, x: number, y: number, w: number, share: number): PieceInput => ({
    kind: "text", x, y, w, text, font: "space-grotesk", size: type(share), weight: 700, color: strong, lineHeight: 1.1,
  });
  const body = (text: string, x: number, y: number, w: number, share = 0.032): PieceInput => ({
    kind: "text", x, y, w, text, font: "geist", size: type(share), weight: 400, color: soft, lineHeight: 1.4,
  });
  const top = Math.round(size.h * 0.12);
  const tall = (piece: PieceInput) => textHeight(TextPiece.parse({ ...piece, id: "measure" }));
  switch (layout) {
    case "blank":
      return [];
    case "title": {
      const title = heading(words.title ?? "A title for this slide", margin, 0, wide, 0.1);
      const subtitle = body(words.subtitle ?? "", margin, 0, wide, 0.034);
      const gap = type(0.04);
      const block = tall(title) + (words.subtitle ? gap + tall(subtitle) : 0);
      title.y = Math.round((size.h - block) / 2);
      subtitle.y = (title.y as number) + tall(title) + gap;
      return words.subtitle ? [title, subtitle] : [title];
    }
    case "statement": {
      const statement = heading(words.text ?? "One sentence that this slide is here to say.", margin, 0, Math.round(wide * 0.9), 0.08);
      statement.y = Math.round((size.h - tall(statement)) / 2);
      return [statement];
    }
    case "text": {
      const head = heading(words.heading ?? "A heading", margin, top, wide, 0.064);
      return [head, body(words.text ?? "", margin, top + tall(head) + type(0.05), Math.round(wide * (size.w > size.h ? 0.66 : 1)))];
    }
    case "columns": {
      const head = heading(words.heading ?? "A heading", margin, top, wide, 0.064);
      const columns = (words.columns ?? []).slice(0, 3);
      const gap = Math.round(margin / 2);
      const count = Math.max(1, columns.length);
      const stacked = size.w <= size.h;
      const width = stacked ? wide : Math.round((wide - gap * (count - 1)) / count);
      const pieces: PieceInput[] = [head];
      let y = top + tall(head) + type(0.07);
      columns.forEach((column, index) => {
        const x = stacked ? margin : margin + index * (width + gap);
        const title = heading(column.heading ?? "", x, y, width, 0.037);
        const text = body(column.text ?? "", x, y + tall(title) + type(0.016), width);
        pieces.push(title, text);
        if (stacked) y += tall(title) + type(0.016) + tall(text) + type(0.05);
      });
      return pieces;
    }
    case "picture": {
      const stacked = size.w <= size.h;
      const pictureBox = stacked
        ? { x: 0, y: 0, w: size.w, h: Math.round(size.h * 0.45) }
        : { x: Math.round(size.w / 2), y: 0, w: size.w - Math.round(size.w / 2), h: size.h };
      const x = margin;
      const w = stacked ? wide : Math.round(size.w / 2) - margin * 2 + Math.round(margin / 2);
      const y = stacked ? pictureBox.h + type(0.07) : top;
      const head = heading(words.heading ?? "A heading", x, y, w, 0.064);
      const pieces: PieceInput[] = [head, body(words.text ?? "", x, y + tall(head) + type(0.05), w)];
      // With no picture given, a quiet box holds its place.
      pieces.unshift(
        words.picture
          ? { kind: "picture", ...pictureBox, file: words.picture, fit: "fill" }
          : { kind: "shape", ...pictureBox, fill: dark ? "#1E2328" : "#DAD8D2" },
      );
      return pieces;
    }
  }
}

/** A design as an agent reads it: every piece with the height Catervas worked out for it. */
export function describePage(page: DesignPage, number: number, size: DesignSize) {
  return {
    page: number,
    id: page.id,
    background: page.background,
    pieces: page.pieces.map((piece) => (piece.kind === "text" ? { ...piece, height: textHeight(piece), lines: textLines(piece).length } : piece)),
    warnings: pageWarnings(page, size),
  };
}
