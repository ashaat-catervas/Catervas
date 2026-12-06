import dagre from "@dagrejs/dagre";
import { z } from "zod";
import { BOARD_LIMITS, BoardShape, BoardTone, isPictureShape, PICTURE, pictureFrame, type BoardArrow, type BoardDoc, type BoardItem, type BoardSide } from "./board.js";
import { findLogo, nearestLogos } from "./logos.js";

/**
 * Drawings that agents make on whiteboards. An agent says which boxes there
 * are and which arrows join them; Catervas works out every size and position,
 * because an agent cannot see the board.
 */

export const DRAWING_LIMITS = { boxes: 100, arrows: 300, groups: 20, boxId: 40 } as const;

/** The space left between a new drawing and what is already on the board. */
const BESIDE_GAP = 160;
/** How far below the title the boxes start. */
const TITLE_SPACE = 64;

export const DrawingBox = z.object({
  id: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, "A box's id may hold only letters, digits, - and _, such as \"load\" or \"step-2\".")
    .max(DRAWING_LIMITS.boxId),
  text: z.string().min(1, "Every box needs words in it.").max(2000),
  /**
   * A note is a block of text on a grey background, for a remark beside the
   * drawing. Left out, a box with a logo is the logo itself, and any other box
   * is a rounded box.
   */
  shape: z.enum([...BoardShape.options, "note"]).optional(),
  /**
   * A technology's logo, by its id, its name or another usual way of writing
   * it, such as "nodejs", "Node.js" or "k8s". A logo Catervas does not have is
   * left off, and the answer to the agent says so; the drawing is still made.
   */
  logo: z.string().max(60).optional(),
  tone: BoardTone.default("plain"),
  /** The group the box belongs to, by the group's id. */
  group: z.string().optional(),
});
export type DrawingBox = z.infer<typeof DrawingBox>;

export const DrawingArrow = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().max(BOARD_LIMITS.label).default(""),
});
export type DrawingArrow = z.infer<typeof DrawingArrow>;

export const DrawingGroup = z.object({
  id: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, "A group's id may hold only letters, digits, - and _, such as \"data\".")
    .max(DRAWING_LIMITS.boxId),
  title: z.string().trim().min(1, "Every group needs a title.").max(BOARD_LIMITS.label),
  /**
   * The logo of a platform that holds the boxes in the group, such as a
   * Kubernetes cluster or an AWS account, shown before its title. Written as
   * for a box; a logo Catervas does not have is left off and named.
   */
  logo: z.string().max(60).optional(),
});
export type DrawingGroup = z.infer<typeof DrawingGroup>;

export const DrawingInput = z
  .object({
    title: z.string().trim().min(1, "A drawing needs a title.").max(BOARD_LIMITS.label),
    /** "right" draws the flow from left to right; "down" from top to bottom. */
    direction: z.enum(["right", "down"]).default("right"),
    boxes: z.array(DrawingBox).min(1, "A drawing needs at least one box.").max(DRAWING_LIMITS.boxes),
    arrows: z.array(DrawingArrow).max(DRAWING_LIMITS.arrows).default([]),
    /** Labelled areas that hold related boxes, such as "Where data is kept". */
    groups: z.array(DrawingGroup).max(DRAWING_LIMITS.groups).default([]),
  })
  .superRefine((input, context) => {
    const issue = (message: string) => context.addIssue({ code: "custom", message });
    const ids = new Set<string>();
    for (const box of input.boxes) {
      if (ids.has(box.id)) issue(`Two boxes have the id "${box.id}". Give each box its own id.`);
      ids.add(box.id);
    }
    const groups = new Set<string>();
    for (const group of input.groups) {
      if (groups.has(group.id)) issue(`Two groups have the id "${group.id}". Give each group its own id.`);
      groups.add(group.id);
    }
    for (const box of input.boxes) {
      if (box.group !== undefined && !groups.has(box.group)) {
        issue(`The box "${box.id}" is in the group "${box.group}", but no group has that id. Add it to groups.`);
      }
    }
    for (const arrow of input.arrows) {
      for (const end of [arrow.from, arrow.to]) {
        if (!ids.has(end)) issue(`An arrow from "${arrow.from}" to "${arrow.to}" names "${end}", but no box has that id.`);
      }
    }
  })
  .transform((input) => ({
    ...input,
    // Each box's logo becomes the id Catervas keeps it under, and a box with a logo and no shape becomes the logo.
    boxes: input.boxes.map(({ logo: asked, shape, ...box }) => {
      const logo = asked === undefined || asked.trim() === "" ? undefined : findLogo(asked)?.id;
      const placed = shape ?? (logo ? "logo" : "rounded");
      return { ...box, shape: placed === "logo" && !logo ? ("rounded" as const) : placed, ...(logo && placed !== "note" && { logo }) };
    }),
    groups: input.groups.map(({ logo: asked, ...group }) => {
      const logo = asked === undefined || asked.trim() === "" ? undefined : findLogo(asked)?.id;
      return { ...group, ...(logo && { logo }) };
    }),
  }));
export type DrawingInput = z.output<typeof DrawingInput>;
/** A drawing as an agent writes it, before Catervas fills in what was left out. */
export type DrawingRequest = z.input<typeof DrawingInput>;

/**
 * What an agent should hear about the logos it asked for that Catervas does
 * not have, each with the nearest logos there are, so it can redraw with one
 * of them. Boxes asking for a logo with a note shape are named too, because a
 * note carries no logo. Empty when every logo was found.
 */
export function logoProblems(boxes: unknown, groups?: unknown): string[] {
  const problems: string[] = [];
  for (const group of Array.isArray(groups) ? groups : []) {
    if (typeof group !== "object" || group === null) continue;
    const { id, logo } = group as { id?: unknown; logo?: unknown };
    if (typeof logo !== "string" || logo.trim() === "" || findLogo(logo)) continue;
    const near = nearestLogos(logo);
    problems.push(
      `There is no logo "${logo}", so the group "${String(id)}" was drawn without one.` +
        (near.length > 0 ? ` Logos with a similar name: ${near.join(", ")}.` : ""),
    );
  }
  if (!Array.isArray(boxes)) return problems;
  for (const box of boxes) {
    if (typeof box !== "object" || box === null) continue;
    const { id, logo, shape } = box as { id?: unknown; logo?: unknown; shape?: unknown };
    if (typeof logo !== "string" || logo.trim() === "") continue;
    if (shape === "note") {
      problems.push(`The box "${String(id)}" is a note, and a note carries no logo, so "${logo}" was left off.`);
      continue;
    }
    if (findLogo(logo)) continue;
    const near = nearestLogos(logo);
    problems.push(
      `There is no logo "${logo}", so the box "${String(id)}" was drawn without one.` +
        (near.length > 0
          ? ` Logos with a similar name: ${near.join(", ")}. Use one only if it is the same technology; otherwise leave the logo out.`
          : " The logo field lists every logo there is."),
    );
  }
  return problems;
}

/** The words of a refused drawing, one line for each problem, for the agent to act on. */
export function drawingProblems(error: z.ZodError): string {
  return error.issues
    .map((issue) => (issue.path.length > 0 && issue.code !== "custom" ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
    .join("\n");
}

// ---- sizes -----------------------------------------------------------------------

const LETTER = 8;
const LINE = 20;
const WRAP = 28;
/** The words under a picture are wrapped narrower, and their letters are counted a little smaller. */
const PICTURE_WRAP = 20;
const PICTURE_LETTER = 7.4;
/** How large a logo is drawn above the words of a plain shape. */
export const LOGO_IN_BOX = 30;

/** Break words into lines of at most `wrap` letters, as they will roughly be drawn. */
function lines(text: string, wrap = WRAP): string[] {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length > wrap) {
        out.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
      while (line.length > wrap) {
        out.push(line.slice(0, wrap));
        line = line.slice(wrap);
      }
    }
    out.push(line);
  }
  return out;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * A box's size, worked out from its words. The daemon cannot measure drawn
 * text, so it counts letters: about 8 pixels a letter, wrapped at 28 letters.
 * A diamond and an ellipse hold less text in the same box, so they are larger.
 */
export function boxSize(box: { text: string; shape: DrawingInput["boxes"][number]["shape"]; logo?: string }): { width: number; height: number } {
  if (isPictureShape(box.shape)) {
    // A picture with its words under it, wrapped narrower than in a box, so the box hugs its picture.
    const label = lines(box.text, PICTURE_WRAP);
    const widest = Math.max(...label.map((line) => line.length));
    return {
      width: Math.round(clamp(widest * PICTURE_LETTER + 20, 104, 200)),
      height: PICTURE.top + PICTURE.size + PICTURE.gap + label.length * LINE + 6,
    };
  }
  const wrapped = lines(box.text);
  const longest = Math.max(...wrapped.map((line) => line.length));
  let width = clamp(longest * LETTER + 40, 140, 280);
  let height = clamp(wrapped.length * LINE + 36, 64, 480);
  // How much larger each shape is than its words, because its outline leaves
  // less room inside: a database's rim, a cloud's bumps, a person's figure.
  const grow: Partial<Record<string, [number, number, number]>> = {
    // [times the width, times the height, pixels added to the height]
    diamond: [1.5, 1.6, 0],
    ellipse: [1.25, 1.3, 0],
  };

  const [wide, tall, extra] = grow[box.shape] ?? [1, 1, 0];
  // A plain shape with a logo shows the logo above its words.
  const logoRoom = box.logo ? LOGO_IN_BOX + 6 : 0;
  return { width: Math.round(Math.max(120, width * wide)), height: Math.round(height * tall + extra + logoRoom) };
}

// ---- arranging -------------------------------------------------------------------

export interface Placed {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlacedArrow {
  /** The path, from where it leaves its first box to where it arrives at its second. */
  points: { x: number; y: number }[];
  /** Where its words go, when it has any. */
  label?: { x: number; y: number };
  fromSide: BoardSide;
  toSide: BoardSide;
}

export interface Layout {
  /** In the order the boxes were given. */
  boxes: Placed[];
  /** In the order the groups were given, each with room for its title. */
  groups: Placed[];
  /** In the order the arrows were given. */
  arrows: PlacedArrow[];
}

/** The space between boxes side by side, and between one step of the flow and the next. */
const BOX_GAP = 56;
const LAYER_GAP = 100;
/** The room a group keeps around its boxes, and above them for its title. */
const GROUP_PAD = 20;
const GROUP_TITLE = 30;
/** Roughly how much room an arrow's words take. */
const LABEL_LETTER = 7;
const LABEL_HEIGHT = 22;

/**
 * Which side of a box an arrow should leave from (or arrive at), judged by
 * where its path goes next. A path that goes on past the box's right edge
 * leaves from the right, and so on; only a path that stays within the box's
 * width (its height, top to bottom) leaves from the top or bottom.
 */
function sideToward(box: Placed, next: { x: number; y: number }, down: boolean): BoardSide {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  if (down) {
    if (next.y >= bottom - 1) return "bottom";
    if (next.y <= box.y + 1) return "top";
    return next.x < box.x + box.width / 2 ? "left" : "right";
  }
  if (next.x >= right - 1) return "right";
  if (next.x <= box.x + 1) return "left";
  return next.y < box.y + box.height / 2 ? "top" : "bottom";
}

/**
 * Where an arrow joins a box on the board: the middle of one of its sides. A
 * box drawn as a picture with words under it is joined at its picture: the
 * middle of the picture's left or right edge, the top of the picture, or the
 * bottom of the box, below its words.
 */
export function sideMiddle(box: { x: number; y: number; width: number; height: number; shape?: string }, side: BoardSide): { x: number; y: number } {
  if (isPictureShape(box.shape)) {
    const frame = pictureFrame(box);
    const middle = box.y + frame.y + frame.size / 2;
    switch (side) {
      case "top":
        return { x: box.x + box.width / 2, y: box.y + frame.y };
      case "bottom":
        return { x: box.x + box.width / 2, y: box.y + box.height };
      case "left":
        return { x: box.x + frame.x, y: middle };
      case "right":
        return { x: box.x + frame.x + frame.size, y: middle };
    }
  }
  switch (side) {
    case "top":
      return { x: box.x + box.width / 2, y: box.y };
    case "bottom":
      return { x: box.x + box.width / 2, y: box.y + box.height };
    case "left":
      return { x: box.x, y: box.y + box.height / 2 };
    case "right":
      return { x: box.x + box.width, y: box.y + box.height / 2 };
  }
}

/** The space between groups, which is wider than between boxes so that groups read as apart. */
const UNIT_GAP = 72;
const UNIT_LAYER_GAP = 120;

type Pt = { x: number; y: number };
type DagreEdge = { points: Pt[]; x?: number; y?: number };

/** The room an arrow's words need, for dagre to keep free. */
function labelRoom(label: string): Record<string, unknown> {
  return label ? { width: label.length * LABEL_LETTER + 20, height: LABEL_HEIGHT, labelpos: "c" } : {};
}

// ---- arrows between groups, routed around boxes ------------------------------------------------

type Rect = { x: number; y: number; width: number; height: number };

/** How far an arrow between groups keeps from a box or a group it passes, and how far it leaves its box straight. */
const CLEAR = 12;
const STUB = CLEAR + 6;
/** What a bend costs in a route, in the same units as length, so that a route with fewer bends wins. */
const BEND = 60;

const OUTWARD: Record<BoardSide, Pt> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };

/** Where an arrow leaving a box by one side first stands clear of the box, straight out from where it leaves. */
function stubOf(box: Rect, port: Pt, side: BoardSide): Pt {
  switch (side) {
    case "left":
      return { x: box.x - STUB, y: port.y };
    case "right":
      return { x: box.x + box.width + STUB, y: port.y };
    case "top":
      return { x: port.x, y: box.y - STUB };
    case "bottom":
      return { x: port.x, y: box.y + box.height + STUB };
  }
}

/** Whether a straight piece, across or down, runs through the inside of a rectangle; running along its edge does not. */
function crosses(a: Pt, b: Pt, r: Rect): boolean {
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  return right > r.x + 0.5 && left < r.x + r.width - 0.5 && bottom > r.y + 0.5 && top < r.y + r.height - 0.5;
}

/** A small heap of numbers with their items, smallest first, for finding the cheapest route. */
class Heap<T> {
  private items: { cost: number; item: T }[] = [];
  get size(): number {
    return this.items.length;
  }
  push(cost: number, item: T): void {
    const items = this.items;
    items.push({ cost, item });
    let at = items.length - 1;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (items[up]!.cost <= items[at]!.cost) break;
      [items[up], items[at]] = [items[at]!, items[up]!];
      at = up;
    }
  }
  pop(): { cost: number; item: T } {
    const items = this.items;
    const top = items[0]!;
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let at = 0;
      for (;;) {
        const l = 2 * at + 1;
        const r = l + 1;
        let low = at;
        if (l < items.length && items[l]!.cost < items[low]!.cost) low = l;
        if (r < items.length && items[r]!.cost < items[low]!.cost) low = r;
        if (low === at) break;
        [items[low], items[at]] = [items[at]!, items[low]!];
        at = low;
      }
    }
    return top;
  }
}

/**
 * A path for an arrow between two boxes that goes around every rectangle in `blocked`, made of pieces across and
 * down. The arrow may leave and arrive by any side of its boxes; each pair of sides is tried at once, and the path
 * with the least length plus BEND for each bend wins. The lines the path can run along are the edges of the blocked
 * rectangles, kept CLEAR away, so a path always passes boxes with room to spare. Pieces earlier arrows already use
 * cost more, so that two arrows take different lines where they can. Null when every way is blocked.
 */
function routeAround(
  from: Rect & { shape?: string },
  to: Rect & { shape?: string },
  blocked: Rect[],
  used: Set<string>,
): { points: Pt[]; fromSide: BoardSide; toSide: BoardSide } | null {
  const sides: BoardSide[] = ["right", "left", "bottom", "top"];
  const starts = sides.map((side) => {
    const port = sideMiddle(from, side);
    return { side, port, stub: stubOf(from, port, side) };
  });
  const ends = sides.map((side) => {
    const port = sideMiddle(to, side);
    return { side, port, stub: stubOf(to, port, side) };
  });
  const walls = [...blocked, from, to].map((r) => ({ x: r.x - CLEAR, y: r.y - CLEAR, width: r.width + 2 * CLEAR, height: r.height + 2 * CLEAR }));
  const all = [...walls, ...starts.map((s) => ({ ...s.stub, width: 0, height: 0 })), ...ends.map((e) => ({ ...e.stub, width: 0, height: 0 }))];
  const margin = 3 * CLEAR;
  const minX = Math.min(...all.map((r) => r.x)) - margin;
  const maxX = Math.max(...all.map((r) => r.x + r.width)) + margin;
  const minY = Math.min(...all.map((r) => r.y)) - margin;
  const maxY = Math.max(...all.map((r) => r.y + r.height)) + margin;
  const xs = [...new Set([minX, maxX, ...walls.flatMap((r) => [r.x, r.x + r.width]), ...starts.map((s) => s.stub.x), ...ends.map((e) => e.stub.x)])].sort((a, b) => a - b);
  const ys = [...new Set([minY, maxY, ...walls.flatMap((r) => [r.y, r.y + r.height]), ...starts.map((s) => s.stub.y), ...ends.map((e) => e.stub.y)])].sort((a, b) => a - b);
  const xAt = new Map(xs.map((x, i) => [x, i]));
  const yAt = new Map(ys.map((y, i) => [y, i]));
  const open = (i: number, j: number) => !walls.some((r) => xs[i]! > r.x + 0.5 && xs[i]! < r.x + r.width - 0.5 && ys[j]! > r.y + 0.5 && ys[j]! < r.y + r.height - 0.5);
  // A way out of a box is usable when its straight piece crosses no other box and ends clear of everything.
  const stubOpen = (port: Pt, stub: Pt) => !blocked.some((r) => crosses(port, stub, r)) && !walls.some((r) => crosses(stub, stub, r));
  // A state is a crossing of the lines and the direction the path arrived in it: 0 across, 1 down.
  const key = (i: number, j: number, d: number) => (i * ys.length + j) * 2 + d;
  const best = new Map<number, number>();
  const back = new Map<number, number>();
  const heap = new Heap<number>();
  const startOf = new Map<number, (typeof starts)[number]>();
  for (const start of starts) {
    if (!stubOpen(start.port, start.stub)) continue;
    const i = xAt.get(start.stub.x)!;
    const j = yAt.get(start.stub.y)!;
    const d = start.side === "left" || start.side === "right" ? 0 : 1;
    // Leaving against the flow, or out of the back of a box, is allowed but costs as much as a bend.
    const k = key(i, j, d);
    const cost = start.side === "right" || start.side === "bottom" ? 0 : BEND / 2;
    if (cost < (best.get(k) ?? Infinity)) {
      best.set(k, cost);
      startOf.set(k, start);
      heap.push(cost, k);
    }
  }
  const endAt = new Map<number, (typeof ends)[number][]>();
  for (const end of ends) {
    if (!stubOpen(end.port, end.stub)) continue;
    const at = xAt.get(end.stub.x)! * ys.length + yAt.get(end.stub.y)!;
    endAt.set(at, [...(endAt.get(at) ?? []), end]);
  }
  let found: { k: number; end: (typeof ends)[number]; cost: number } | null = null;
  while (heap.size > 0) {
    const { cost, item: k } = heap.pop();
    if (cost > (best.get(k) ?? Infinity)) continue;
    if (found && cost >= found.cost) break;
    const d = k % 2;
    const cell = (k - d) / 2;
    const i = Math.floor(cell / ys.length);
    const j = cell % ys.length;
    for (const end of endAt.get(cell) ?? []) {
      const arrive = end.side === "left" || end.side === "right" ? 0 : 1;
      const total = cost + (arrive === d ? 0 : BEND) + (end.side === "left" || end.side === "top" ? 0 : BEND / 2);
      if (!found || total < found.cost) found = { k, end, cost: total };
    }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= xs.length || nj >= ys.length || !open(ni, nj)) continue;
      const a = { x: xs[i]!, y: ys[j]! };
      const b = { x: xs[ni]!, y: ys[nj]! };
      if (walls.some((r) => crosses(a, b, r))) continue;
      const nd = di !== 0 ? 0 : 1;
      const length = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      const piece = di !== 0 ? `x${Math.min(a.x, b.x)},${Math.max(a.x, b.x)},${a.y}` : `y${a.x},${Math.min(a.y, b.y)},${Math.max(a.y, b.y)}`;
      const next = cost + length * (used.has(piece) ? 1.5 : 1) + (nd === d ? 0 : BEND);
      const nk = key(ni, nj, nd);
      if (next < (best.get(nk) ?? Infinity)) {
        best.set(nk, next);
        back.set(nk, k);
        heap.push(next, nk);
      }
    }
  }
  if (!found) return null;
  // Back from the end to the state the path began in, which says by which side it left.
  const cells: Pt[] = [];
  let k = found.k;
  for (;;) {
    const cell = (k - (k % 2)) / 2;
    cells.unshift({ x: xs[Math.floor(cell / ys.length)]!, y: ys[cell % ys.length]! });
    const prev = back.get(k);
    if (prev === undefined) break;
    k = prev;
  }
  const start = startOf.get(k)!;
  const raw = [start.port, ...cells, found.end.port];
  // Only the corners are kept: a point in a straight line between its neighbours adds nothing.
  const points: Pt[] = [];
  for (const point of raw) {
    const last = points[points.length - 1];
    if (last && last.x === point.x && last.y === point.y) continue;
    const before = points[points.length - 2];
    if (before && last && ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y))) points[points.length - 1] = point;
    else points.push(point);
  }
  for (let at = 1; at < points.length; at++) {
    const a = points[at - 1]!;
    const b = points[at]!;
    used.add(a.y === b.y ? `x${Math.min(a.x, b.x)},${Math.max(a.x, b.x)},${a.y}` : `y${a.x},${Math.min(a.y, b.y)},${Math.max(a.y, b.y)}`);
  }
  return { points: hugCorners(points), fromSide: start.side, toSide: found.end.side };
}

/** How close to each corner the extra points of a route sit, which is about the radius of the rounded corner drawn. */
const CORNER = 14;

/**
 * The board draws a route as a smooth curve that only bends toward each point between its ends, so across a long
 * straight piece the curve cuts the corner by a wide margin and can pass over a box. Two extra points next to each
 * corner, CORNER away along each piece, keep the curve on the route with a small rounded corner.
 */
function hugCorners(points: Pt[]): Pt[] {
  if (points.length < 3) return points;
  const out: Pt[] = [points[0]!];
  for (let at = 1; at < points.length - 1; at++) {
    const before = points[at - 1]!;
    const corner = points[at]!;
    const after = points[at + 1]!;
    const toward = (from: Pt, length: number): Pt => {
      const span = Math.abs(from.x - corner.x) + Math.abs(from.y - corner.y);
      const share = span === 0 ? 0 : Math.min(length, span / 2) / span;
      return { x: corner.x + (from.x - corner.x) * share, y: corner.y + (from.y - corner.y) * share };
    };
    out.push(toward(before, CORNER), corner, toward(after, CORNER));
  }
  out.push(points[points.length - 1]!);
  return out;
}

/**
 * Where an arrow's words go along its path: the middle of its longest straight piece that leaves the words clear of
 * every box and of the words already placed, or the middle of its longest piece when none does.
 */
function wordsPlace(points: Pt[], label: string, boxes: Rect[], taken: Rect[]): Pt {
  const width = label.length * LABEL_LETTER + 20;
  const pieces = points.slice(1).map((b, at) => ({ a: points[at]!, b, length: Math.abs(b.x - points[at]!.x) + Math.abs(b.y - points[at]!.y) }));
  pieces.sort((p, q) => q.length - p.length);
  const room = (centre: Pt): Rect => ({ x: centre.x - width / 2, y: centre.y - LABEL_HEIGHT / 2, width, height: LABEL_HEIGHT });
  const free = (r: Rect) => ![...boxes, ...taken].some((o) => r.x < o.x + o.width && o.x < r.x + r.width && r.y < o.y + o.height && o.y < r.y + r.height);
  for (const { a, b } of pieces) {
    // Along the piece, from its middle outward, in steps of a quarter.
    for (const share of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const centre = { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
      const r = room(centre);
      if (free(r)) {
        taken.push(r);
        return centre;
      }
    }
  }
  const { a, b } = pieces[0]!;
  const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  taken.push(room(centre));
  return centre;
}

/**
 * Arrange a drawing with dagre, a widely used open-source package for laying
 * out boxes joined by arrows, in two levels. First the boxes of each group
 * are arranged inside the group, which gives the group its size. Then the
 * groups, and the boxes in no group, are arranged together as if each group
 * were one large box. Groups therefore never overlap, however their boxes are
 * joined. At each level dagre puts things in steps along the flow, orders each
 * step so that fewer arrows cross, leaves room for the arrows' words, and
 * works out a path for every arrow through the gaps. An arrow inside a group
 * takes its path from the first level; an arrow between groups takes it from
 * the second, so it runs around other groups. Positions start at 0,0.
 */
export function arrange(input: Pick<DrawingInput, "boxes" | "arrows" | "direction" | "groups">): Layout {
  const down = input.direction === "down";
  const rankdir = down ? "TB" : "LR";
  const sizes = new Map(input.boxes.map((box) => [box.id, boxSize(box)]));
  const shapes = new Map(input.boxes.map((box) => [box.id, box.shape]));

  // A unit is a group with its boxes, or one box in no group.
  interface Unit {
    key: string;
    group: string | null;
    width: number;
    height: number;
    /** Where each of its boxes sits, from the unit's top-left corner. */
    inside: Map<string, Placed>;
    x: number;
    y: number;
  }
  const units = new Map<string, Unit>();
  const unitOf = new Map<string, Unit>();
  const groupsUsed = input.groups.filter((group) => input.boxes.some((box) => box.group === group.id));
  for (const group of groupsUsed) {
    units.set(`g:${group.id}`, { key: `g:${group.id}`, group: group.id, width: 0, height: 0, inside: new Map(), x: 0, y: 0 });
  }
  for (const box of input.boxes) {
    const unit = box.group
      ? units.get(`g:${box.group}`)!
      : { key: `b:${box.id}`, group: null, width: 0, height: 0, inside: new Map<string, Placed>(), x: 0, y: 0 };
    units.set(unit.key, unit);
    unitOf.set(box.id, unit);
  }
  const isInside = (arrow: DrawingArrow) => unitOf.get(arrow.from)!.group !== null && unitOf.get(arrow.from) === unitOf.get(arrow.to);

  // The first level: the boxes inside each group.
  const innerRoutes = new Map<number, { points: Pt[]; label?: Pt }>();
  for (const unit of units.values()) {
    const members = input.boxes.filter((box) => unitOf.get(box.id) === unit);
    if (unit.group === null) {
      const size = sizes.get(members[0]!.id)!;
      unit.inside.set(members[0]!.id, { id: members[0]!.id, x: 0, y: 0, ...size });
      unit.width = size.width;
      unit.height = size.height;
      continue;
    }
    const graph = new dagre.graphlib.Graph({ multigraph: true });
    graph.setGraph({ rankdir, nodesep: BOX_GAP, ranksep: LAYER_GAP * 0.8, edgesep: 24, marginx: 0, marginy: 0 });
    graph.setDefaultEdgeLabel(() => ({}));
    for (const box of members) graph.setNode(box.id, sizes.get(box.id)!);
    input.arrows.forEach((arrow, at) => {
      if (isInside(arrow) && unitOf.get(arrow.from) === unit) {
        graph.setEdge({ v: arrow.from, w: arrow.to, name: String(at) }, labelRoom(arrow.label));
      }
    });
    dagre.layout(graph);
    const placed = members.map((box) => {
      const node = graph.node(box.id) as { x: number; y: number; width: number; height: number };
      return { id: box.id, x: node.x - node.width / 2, y: node.y - node.height / 2, width: node.width, height: node.height };
    });
    const routes: [number, DagreEdge][] = input.arrows
      .map((arrow, at) => [arrow, at] as const)
      .filter(([arrow]) => isInside(arrow) && unitOf.get(arrow.from) === unit)
      .map(([arrow, at]) => [at, graph.edge({ v: arrow.from, w: arrow.to, name: String(at) }) as DagreEdge]);
    const xs = placed.map((box) => box.x).concat(routes.flatMap(([, edge]) => edge.points.map((point) => point.x)));
    const ys = placed.map((box) => box.y).concat(routes.flatMap(([, edge]) => edge.points.map((point) => point.y)));
    const right = Math.max(...placed.map((box) => box.x + box.width), ...routes.flatMap(([, edge]) => edge.points.map((point) => point.x)));
    const bottom = Math.max(...placed.map((box) => box.y + box.height), ...routes.flatMap(([, edge]) => edge.points.map((point) => point.y)));
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    // Boxes start inside the group's padding, below its title.
    const shift = (point: Pt): Pt => ({ x: point.x - left + GROUP_PAD, y: point.y - top + GROUP_PAD + GROUP_TITLE });
    for (const box of placed) unit.inside.set(box.id, { ...box, ...shift(box) });
    for (const [at, edge] of routes) {
      innerRoutes.set(at, {
        points: edge.points.map(shift),
        ...(edge.x !== undefined && edge.y !== undefined && input.arrows[at]!.label && { label: shift({ x: edge.x, y: edge.y }) }),
      });
    }
    unit.width = right - left + 2 * GROUP_PAD;
    unit.height = bottom - top + 2 * GROUP_PAD + GROUP_TITLE;
  }

  // The second level: the groups and the boxes in no group, together.
  const outer = new dagre.graphlib.Graph({ multigraph: true });
  outer.setGraph({ rankdir, nodesep: UNIT_GAP, ranksep: UNIT_LAYER_GAP, edgesep: 24, marginx: 0, marginy: 0 });
  outer.setDefaultEdgeLabel(() => ({}));
  for (const unit of units.values()) outer.setNode(unit.key, { width: unit.width, height: unit.height });
  // The groups read in the order the agent listed them, left to right (top to
  // bottom), as a person drawing a system decides which column comes first.
  // A strong hidden link from each group to the next keeps that order; dagre
  // only uses it to place the groups and never draws it.
  groupsUsed.slice(1).forEach((group, at) => {
    outer.setEdge({ v: `g:${groupsUsed[at]!.id}`, w: `g:${group.id}`, name: `order:${at}` }, { weight: 50, minlen: 1 });
  });
  input.arrows.forEach((arrow, at) => {
    if (!isInside(arrow)) {
      outer.setEdge({ v: unitOf.get(arrow.from)!.key, w: unitOf.get(arrow.to)!.key, name: String(at) }, labelRoom(arrow.label));
    }
  });
  dagre.layout(outer);
  for (const unit of units.values()) {
    const node = outer.node(unit.key) as { x: number; y: number };
    unit.x = node.x - unit.width / 2;
    unit.y = node.y - unit.height / 2;
  }

  // Everything in board positions.
  const at = (unit: Unit, point: Pt): Pt => ({ x: unit.x + point.x, y: unit.y + point.y });
  const boxes = input.boxes.map((box) => {
    const unit = unitOf.get(box.id)!;
    const inside = unit.inside.get(box.id)!;
    return { ...inside, ...at(unit, inside) };
  });
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const groups = groupsUsed.map((group) => {
    const unit = units.get(`g:${group.id}`)!;
    return { id: group.id, x: unit.x, y: unit.y, width: unit.width, height: unit.height };
  });
  const arrows: PlacedArrow[] = input.arrows.map((arrow, index) => {
    const from = byId.get(arrow.from)!;
    const to = byId.get(arrow.to)!;
    let points: Pt[];
    let label: Pt | undefined;
    if (isInside(arrow)) {
      const unit = unitOf.get(arrow.from)!;
      const route = innerRoutes.get(index)!;
      points = route.points.map((point) => at(unit, point));
      label = route.label && at(unit, route.label);
    } else {
      const edge = outer.edge({ v: unitOf.get(arrow.from)!.key, w: unitOf.get(arrow.to)!.key, name: String(index) }) as DagreEdge;
      // dagre's path runs from group to group; its ends are moved onto the boxes themselves.
      points = edge.points.map((point) => ({ x: point.x, y: point.y }));
      if (unitOf.get(arrow.from)!.group !== null) points[0] = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
      if (unitOf.get(arrow.to)!.group !== null) points[points.length - 1] = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
      if (points.length === 2) {
        // A straight path has no bend to judge a side from, so its middle is added.
        points.splice(1, 0, { x: (points[0]!.x + points[1]!.x) / 2, y: (points[0]!.y + points[1]!.y) / 2 });
      }
      label = arrow.label && edge.x !== undefined && edge.y !== undefined ? { x: edge.x, y: edge.y } : undefined;
    }
    const fromSide = sideToward(from, points[1]!, down);
    const toSide = sideToward(to, points[points.length - 2]!, down);
    // The ends are moved to where the board joins an arrow to a box: the middle of a side, or a picture's edge.
    points[0] = sideMiddle({ ...from, shape: shapes.get(arrow.from) }, fromSide);
    points[points.length - 1] = sideMiddle({ ...to, shape: shapes.get(arrow.to) }, toSide);
    return { points, ...(label && { label }), fromSide, toSide };
  });

  // Arrows between groups: dagre's path runs from group to group and does not see the boxes inside them, so it can
  // cross a box or a group's words, and several arrows between two groups put their words in one spot. Each such
  // arrow is routed again around every box it does not join and every group that holds neither of its boxes, and
  // its words go where they cover no box and no other words. Words of arrows inside groups are placed first.
  const pictures = boxes.map((box) => ({ ...box, shape: shapes.get(box.id) }));
  const taken: Rect[] = arrows.flatMap((arrow, index) =>
    isInside(input.arrows[index]!) && arrow.label
      ? [{ x: arrow.label.x - (input.arrows[index]!.label.length * LABEL_LETTER + 20) / 2, y: arrow.label.y - LABEL_HEIGHT / 2, width: input.arrows[index]!.label.length * LABEL_LETTER + 20, height: LABEL_HEIGHT }]
      : [],
  );
  const used = new Set<string>();
  input.arrows.forEach((arrow, index) => {
    if (isInside(arrow) || arrow.from === arrow.to) return;
    const fromGroup = input.boxes.find((box) => box.id === arrow.from)!.group;
    const toGroup = input.boxes.find((box) => box.id === arrow.to)!.group;
    // Between two boxes in no group, dagre already sees both boxes as boxes and routes around the others.
    if (!fromGroup && !toGroup) return;
    const blocked: Rect[] = [
      ...pictures.filter((box) => box.id !== arrow.from && box.id !== arrow.to),
      ...groups.filter((group) => group.id !== fromGroup && group.id !== toGroup),
    ];
    const route = routeAround({ ...byId.get(arrow.from)!, shape: shapes.get(arrow.from) }, { ...byId.get(arrow.to)!, shape: shapes.get(arrow.to) }, blocked, used);
    if (!route) return;
    const placed = arrows[index]!;
    placed.points = route.points;
    placed.fromSide = route.fromSide;
    placed.toSide = route.toSide;
    if (arrow.label) placed.label = wordsPlace(route.points, arrow.label, boxes, taken);
  });

  // Start at 0,0, whatever dagre's own corner was.
  const xs = [...boxes, ...groups].map((box) => box.x).concat(arrows.flatMap((arrow) => arrow.points.map((point) => point.x)));
  const ys = [...boxes, ...groups].map((box) => box.y).concat(arrows.flatMap((arrow) => arrow.points.map((point) => point.y)));
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const shift = <T extends Pt>(point: T): T => ({ ...point, x: Math.round(point.x - left), y: Math.round(point.y - top) });
  const whole = (box: Placed): Placed => ({ ...shift(box), width: Math.round(box.width), height: Math.round(box.height) });
  return {
    boxes: boxes.map(whole),
    groups: groups.map(whole),
    arrows: arrows.map((arrow) => ({
      ...arrow,
      points: arrow.points.map(shift),
      ...(arrow.label && { label: shift(arrow.label) }),
    })),
  };
}

// ---- putting a drawing on a board --------------------------------------------------

/** The id a box of a drawing has on the board, made from the drawing's id and the agent's own id for it. */
export function boardIdOf(drawing: string, box: string): string {
  return `${drawing}-${box}`;
}

/** The id a group of a drawing has on the board. A box's id cannot hold a dot, so the two never meet. */
export function groupIdOf(drawing: string, group: string): string {
  return `${drawing}.${group}`;
}

/** The agent's own id for a box or group of a drawing, or the board's id for anything else. */
export function localIdOf(item: Pick<BoardItem, "id" | "drawing">): string {
  if (!item.drawing || item.id === item.drawing) return item.id;
  for (const mark of ["-", "."]) {
    if (item.id.startsWith(`${item.drawing}${mark}`)) return item.id.slice(item.drawing.length + 1);
  }
  return item.id;
}

/** The rectangle around everything on a board, or null for an empty board. */
function bounds(doc: BoardDoc): { left: number; top: number; right: number; bottom: number } | null {
  const boxes = [...doc.items, ...doc.workflows];
  if (boxes.length === 0) return null;
  return {
    left: Math.min(...boxes.map((box) => box.x)),
    top: Math.min(...boxes.map((box) => box.y)),
    right: Math.max(...boxes.map((box) => box.x + box.width)),
    bottom: Math.max(...boxes.map((box) => box.y + box.height)),
  };
}

/** Where a new drawing goes: to the right of everything on the board, level with its top. */
export function besideEverything(doc: BoardDoc): { x: number; y: number } {
  const around = bounds(doc);
  return around ? { x: Math.round(around.right + BESIDE_GAP), y: Math.round(around.top) } : { x: 0, y: 0 };
}

/** The things on a board that make up one drawing, and its arrows. */
export function drawingParts(doc: BoardDoc, drawing: string): { items: BoardItem[]; arrows: BoardArrow[] } {
  return {
    items: doc.items.filter((item) => item.drawing === drawing),
    arrows: doc.arrows.filter((arrow) => arrow.drawing === drawing),
  };
}

/**
 * Groups first, in the order they had, then everything else in its order. The
 * canvas draws a group behind its boxes by putting it first, so a board kept
 * in this order comes back from the canvas exactly as it was.
 */
export function groupsFirst(items: BoardItem[]): BoardItem[] {
  return [...items.filter((item) => item.kind === "group"), ...items.filter((item) => item.kind !== "group")];
}

/** Drop arrows whose box has gone, and forget a group that has gone. */
function tidy(doc: BoardDoc): BoardDoc {
  const ids = new Set(doc.items.map((item) => item.id));
  const groups = new Set(doc.items.filter((item) => item.kind === "group").map((item) => item.id));
  return {
    ...doc,
    items: groupsFirst(doc.items).map((item) => {
      if (item.group === undefined || groups.has(item.group)) return item;
      const { group: _gone, ...rest } = item;
      return rest;
    }),
    arrows: doc.arrows.filter((arrow) => ids.has(arrow.from) && ids.has(arrow.to)),
  };
}

/** The board's own things for a drawing, placed with its title's top-left corner at `at`. */
function drawingThings(drawing: string, input: DrawingInput, by: string, at: { x: number; y: number }): { items: BoardItem[]; arrows: BoardArrow[] } {
  const layout = arrange(input);
  const left = at.x;
  const top = at.y + TITLE_SPACE;
  const move = (point: { x: number; y: number }) => ({ x: left + point.x, y: top + point.y });
  const titleWidth = clamp(input.title.length * 10 + 24, 200, 900);
  const items: BoardItem[] = [
    { id: drawing, kind: "text", x: at.x, y: at.y, width: titleWidth, height: 52, text: input.title, tone: "dark", drawing, by },
  ];
  // Groups come before their boxes, so that they are drawn behind them.
  const groupsById = new Map(input.groups.map((group) => [group.id, group]));
  for (const placed of layout.groups) {
    items.push({
      id: groupIdOf(drawing, placed.id),
      kind: "group",
      ...move(placed),
      width: placed.width,
      height: placed.height,
      text: groupsById.get(placed.id)!.title,
      ...(groupsById.get(placed.id)!.logo && { logo: groupsById.get(placed.id)!.logo }),
      tone: "plain",
      drawing,
      by,
    });
  }
  input.boxes.forEach((box, at) => {
    const placed = layout.boxes[at]!;
    items.push({
      id: boardIdOf(drawing, box.id),
      kind: box.shape === "note" ? "note" : "shape",
      ...(box.shape !== "note" && { shape: box.shape }),
      ...(box.logo && { logo: box.logo }),
      ...move(placed),
      width: placed.width,
      height: placed.height,
      text: box.text,
      tone: box.tone,
      ...(box.group && { group: groupIdOf(drawing, box.group) }),
      drawing,
      by,
    });
  });
  // Each drawing, and each redrawing, gets arrow ids of its own, so that an old
  // arrow kept by an open tab can never be taken for a new one.
  const fresh = Math.random().toString(36).slice(2, 7);
  const arrows: BoardArrow[] = input.arrows.map((arrow, at) => {
    const placed = layout.arrows[at]!;
    return {
      id: `${drawing}~${fresh}${at + 1}`,
      from: boardIdOf(drawing, arrow.from),
      to: boardIdOf(drawing, arrow.to),
      fromSide: placed.fromSide,
      toSide: placed.toSide,
      label: arrow.label,
      route: { points: placed.points.map(move), ...(placed.label && { label: move(placed.label) }) },
      drawing,
      by,
    };
  });
  return { items, arrows };
}

/** Add a new drawing to a board, beside everything already on it. */
export function addDrawing(doc: BoardDoc, drawing: string, input: DrawingInput, by: string): BoardDoc {
  const things = drawingThings(drawing, input, by, besideEverything(doc));
  return { ...doc, items: groupsFirst([...doc.items, ...things.items]), arrows: [...doc.arrows, ...things.arrows] };
}

/**
 * Replace what is in a drawing, keeping its place on the board: the new title
 * goes where the old one was. Arrows the owner drew to its old boxes go with
 * the boxes.
 */
export function replaceDrawing(doc: BoardDoc, drawing: string, input: DrawingInput, by: string): BoardDoc {
  const old = drawingParts(doc, drawing).items;
  const title = old.find((item) => item.id === drawing);
  const at = title
    ? { x: title.x, y: title.y }
    : old.length > 0
      ? { x: Math.min(...old.map((item) => item.x)), y: Math.min(...old.map((item) => item.y)) - TITLE_SPACE }
      : besideEverything(doc);
  const things = drawingThings(drawing, input, by, at);
  return tidy({
    ...doc,
    items: [...doc.items.filter((item) => item.drawing !== drawing), ...things.items],
    arrows: [...doc.arrows.filter((arrow) => arrow.drawing !== drawing), ...things.arrows],
  });
}

/** Take a drawing off a board, with every arrow left joined to it. */
export function removeDrawing(doc: BoardDoc, drawing: string): BoardDoc {
  return tidy({
    ...doc,
    items: doc.items.filter((item) => item.drawing !== drawing),
    arrows: doc.arrows.filter((arrow) => arrow.drawing !== drawing),
  });
}

// ---- the board as words, for an agent ---------------------------------------------

export interface DrawingSummary {
  id: string;
  title: string;
  by: string | null;
  groups: { id: string; title: string; logo?: string }[];
  boxes: { id: string; text: string; shape: string; logo?: string; tone: string; group?: string }[];
  arrows: { from: string; to: string; label: string }[];
}

/** The drawings on a board, each with its title and who drew it. */
export function drawingsOf(doc: BoardDoc): DrawingSummary[] {
  const ids: string[] = [];
  for (const item of doc.items) if (item.drawing && !ids.includes(item.drawing)) ids.push(item.drawing);
  const items = new Map(doc.items.map((item) => [item.id, item]));
  const name = (id: string) => {
    const item = items.get(id);
    return item ? localIdOf(item) : id;
  };
  return ids.map((drawing) => {
    const parts = drawingParts(doc, drawing);
    const title = parts.items.find((item) => item.id === drawing);
    return {
      id: drawing,
      title: title ? title.text : "(its title was deleted)",
      by: title?.by ?? parts.items.find((item) => item.by)?.by ?? null,
      groups: parts.items
        .filter((item) => item.kind === "group")
        .map((item) => ({ id: localIdOf(item), title: item.text, ...(item.logo && { logo: item.logo }) })),
      boxes: parts.items
        .filter((item) => item.id !== drawing && item.kind !== "group")
        .map((item) => ({
          id: localIdOf(item),
          text: item.text,
          shape: item.kind === "shape" ? (item.shape ?? "rectangle") : item.kind,
          ...(item.logo && { logo: item.logo }),
          tone: item.tone,
          ...(item.group && { group: name(item.group) }),
        })),
      arrows: parts.arrows.map((arrow) => ({ from: name(arrow.from), to: name(arrow.to), label: arrow.label })),
    };
  });
}

/**
 * Everything on a board as an agent reads it: the drawings, then the owner's
 * own things, then the workflows by name. Positions are left out.
 */
export function describeBoard(doc: BoardDoc): {
  drawings: DrawingSummary[];
  other: { boxes: { id: string; kind: string; logo?: string; text: string }[]; arrows: { from: string; to: string; label: string }[] };
  workflows: { name: string; steps: { kind: string; title: string }[] }[];
} {
  const items = new Map(doc.items.map((item) => [item.id, item]));
  const name = (id: string) => {
    const item = items.get(id);
    return item ? localIdOf(item) : id;
  };
  return {
    drawings: drawingsOf(doc),
    other: {
      boxes: doc.items
        .filter((item) => !item.drawing)
        .map((item) => ({
          id: item.id,
          kind: item.kind === "shape" ? (item.shape ?? "rectangle") : item.kind,
          ...(item.logo && { logo: item.logo }),
          text: item.text,
        })),
      arrows: doc.arrows.filter((arrow) => !arrow.drawing).map((arrow) => ({ from: name(arrow.from), to: name(arrow.to), label: arrow.label })),
    },
    workflows: doc.workflows.map((workflow) => ({
      name: workflow.name,
      steps: workflow.steps.map((step) => ({ kind: step.kind, title: step.title })),
    })),
  };
}

/** Drop arrows whose box has gone. */
function withoutLooseArrows(doc: BoardDoc): BoardDoc {
  return tidy(doc);
}

// ---- keeping both people's changes --------------------------------------------------

/** The same value written the same way, whatever order its fields are in. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function mergeById<T extends { id: string }>(base: T[], mine: T[], theirs: T[]): T[] {
  const before = new Map(base.map((each) => [each.id, each]));
  const now = new Map(mine.map((each) => [each.id, each]));
  const changed = (id: string) => canonical(before.get(id)) !== canonical(now.get(id));
  const result = theirs.filter((each) => !changed(each.id) || now.has(each.id)).map((each) => (changed(each.id) ? now.get(each.id)! : each));
  const present = new Set(result.map((each) => each.id));
  for (const each of mine) if (changed(each.id) && !present.has(each.id)) result.push(each);
  return result;
}

/**
 * Put the changes one tab made, since the version it started from (`base`),
 * on top of a newer version someone else saved (`theirs`). For each box, arrow
 * and workflow, the tab's own version wins if the tab changed or deleted it;
 * otherwise the newer version is kept. An arrow left without one of its boxes
 * is dropped.
 */
export function mergeBoards(base: BoardDoc, mine: BoardDoc, theirs: BoardDoc): BoardDoc {
  return withoutLooseArrows({
    items: mergeById(base.items, mine.items, theirs.items),
    arrows: mergeById(base.arrows, mine.arrows, theirs.arrows),
    workflows: mergeById(base.workflows, mine.workflows, theirs.workflows),
  });
}
