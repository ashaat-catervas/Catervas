import { findLogo, isPictureShape, type BoardShape, type BoardTone } from "@catervas/core";
import { BadgeCheck } from "lucide-react";
import { SYMBOL_PICTURES, type PictureShape } from "./symbolPictures";

/**
 * How each shape on a whiteboard is drawn, once, so that the board and the
 * buttons that choose a shape always look the same.
 *
 * The four plain shapes are outlines drawn in a 100 by 100 square that is
 * stretched to the box's size, in the board's greys. Every other shape is a
 * symbol, drawn as a picture of what the part is, such as a bucket for file
 * storage or a shipping container for a program in a container, with the words
 * under it (since 2026-11-29, at the owner's request; until then a symbol was a
 * grey outline with a small mark in its corner). The pictures are in
 * `symbolPictures.ts`; a technology's logo is a picture file in `public/logos/`.
 */

export type PlainShape = "rectangle" | "rounded" | "ellipse" | "diamond";

const OUTLINES: Record<PlainShape, string> = {
  rectangle: "M0,0 H100 V100 H0 Z",
  rounded: "M10,0 H90 A10,14 0 0 1 100,14 V86 A10,14 0 0 1 90,100 H10 A10,14 0 0 1 0,86 V14 A10,14 0 0 1 10,0 Z",
  ellipse: "M0,50 A50,50 0 1 1 100,50 A50,50 0 1 1 0,50 Z",
  diamond: "M50,0 L100,50 L50,100 L0,50 Z",
};

/** How far the words keep from the edges inside each plain shape, so they stay inside its outline. */
export const SHAPE_PADDING: Record<PlainShape, string> = {
  rectangle: "p-3",
  rounded: "p-3",
  ellipse: "p-3",
  diamond: "p-3",
};

/** The outline of a plain shape on the board, in the board's greys. */
export function ShapeOutline({ shape, tone, selected }: { shape: PlainShape; tone: BoardTone; selected: boolean }) {
  return (
    <path
      d={OUTLINES[shape]}
      className={`board-shape board-shape-${tone}`}
      vectorEffect="non-scaling-stroke"
      strokeWidth={selected ? 2 : 1.25}
    />
  );
}

/** Where a technology's logo picture is served from. */
export function logoSource(id: string): string {
  return `/logos/${id}.svg`;
}

/**
 * The picture of a symbol, filling the square it is put in. The pictures are
 * fixed drawings written in this program, never words from a person or an
 * agent, which is why they can be put in as they are.
 */
export function SymbolPicture({ shape, className = "h-full w-full" }: { shape: PictureShape; className?: string }) {
  return <svg viewBox="0 0 64 64" className={className} aria-hidden dangerouslySetInnerHTML={{ __html: SYMBOL_PICTURES[shape] }} />;
}

/**
 * A technology's logo on a white tile, as app icons are shown, so that every
 * logo reads on the dark board and the white one alike, the black ones too.
 * A logo Catervas does not have, such as one from a later version, is an empty
 * tile with a dashed edge.
 */
export function LogoTile({ id, className = "h-full w-full", badge = false }: { id: string | undefined; className?: string; badge?: boolean }) {
  const logo = id ? findLogo(id) : null;
  if (!logo || logo.id !== id) {
    return (
      <span
        aria-hidden
        className={`board-logo-missing flex items-center justify-center rounded-[22%] border border-dashed border-line-mid text-ink-3 ${className}`}
      >
        {!badge && <BadgeCheck size={18} aria-hidden />}
      </span>
    );
  }
  return (
    <span className={`board-logo-tile flex items-center justify-center rounded-[22%] ${badge ? "p-[3px]" : "p-[16%]"} ${className}`} title={logo.name}>
      <img src={logoSource(logo.id)} alt={logo.name} draggable={false} className="h-full w-full object-contain" />
    </span>
  );
}

/** The picture of a picture shape: its symbol, or for the "logo" shape the box's logo. */
export function ShapePicture({ shape, logo }: { shape: BoardShape; logo: string | undefined }) {
  if (shape === "logo") return <LogoTile id={logo} />;
  if (!(shape in SYMBOL_PICTURES)) return <LogoTile id={undefined} />;
  return (
    <>
      <SymbolPicture shape={shape as PictureShape} />
      {logo && (
        // A symbol's logo sits on the lower right corner of its picture, so a server shows it runs Node.js.
        <span className="absolute -bottom-1 -right-2 size-[44%] min-h-4 min-w-4">
          <LogoTile id={logo} badge className="board-logo-badge h-full w-full" />
        </span>
      )}
    </>
  );
}

/** A small picture of a shape for the buttons that choose one. */
export function ShapeIcon({ shape }: { shape: BoardShape }) {
  if (shape === "logo") return <BadgeCheck size={15} aria-hidden />;
  if (isPictureShape(shape) && shape in SYMBOL_PICTURES) return <SymbolPicture shape={shape as PictureShape} className="size-[18px]" />;
  const d = OUTLINES[shape as PlainShape] ?? OUTLINES.rounded;
  return (
    <svg viewBox="-6 -6 112 112" className="size-[15px]" fill="none" stroke="currentColor" strokeWidth={9} strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/**
 * The symbols in the order the chooser lists them, under headings, so that
 * a person finds a symbol by what kind of part it is.
 */
export const SYMBOL_SECTIONS: { title: string; shapes: BoardShape[] }[] = [
  { title: "People and apps", shapes: ["person", "browser", "phone"] },
  { title: "Programs", shapes: ["server", "worker", "function", "container", "vm", "durable-object", "ai"] },
  { title: "Data", shapes: ["database", "cache", "bucket", "disk", "warehouse", "search", "document"] },
  { title: "Messages", shapes: ["queue", "events", "email", "timer"] },
  { title: "Network and security", shapes: ["gateway", "load-balancer", "cdn", "dns", "firewall", "auth", "secrets"] },
  { title: "Outside", shapes: ["cloud", "monitoring", "logo"] },
];
