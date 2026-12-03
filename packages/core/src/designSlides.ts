import { textHeight, TYPEFACES, type Design, type PicturePiece } from "./design.js";

/**
 * A design written into a PowerPoint file. Each text box, shape, line and
 * picture becomes PowerPoint's own kind of thing at the same place and size,
 * so every text box can still be retyped there.
 *
 * The dashboard and the daemon both write PowerPoint files with pptxgenjs.
 * This module does not load the library itself: each side hands it a file
 * made by its own copy, so the dashboard can still fetch the large library
 * only when a PowerPoint file is asked for. `SlideFile` is the small part of
 * pptxgenjs's file this needs.
 *
 * A PowerPoint file names its typefaces and does not carry them. On a
 * computer without one of them PowerPoint draws the words in another, and
 * lines may break differently. Arial, Times New Roman and Courier New are on
 * every computer with Office, which is why Catervas offers them as the safe ones.
 */

// The options are typed loosely: pptxgenjs's own option types belong to the library, which core does not load.
export interface SlideFile {
  title: string;
  layout: string;
  defineLayout(layout: { name: string; width: number; height: number }): void;
  addSlide(): {
    background?: any;
    addText(text: string, options: any): unknown;
    addShape(shape: any, options: any): unknown;
    addImage(options: any): unknown;
  };
}

/** How one picture is handed to PowerPoint: its picture as a data address, and how it sits in its box. */
export interface SlidePicture {
  /** The picture as "image/png;base64,…", with or without "data:" in front, as pptxgenjs takes it. */
  data: string;
  /** The picture's own width and height, in any unit, when PowerPoint should cut or shrink it into the box. Left out, it is stretched to the box. */
  natural?: { w: number; h: number };
}

/** A slide of 1920 by 1080 units is PowerPoint's usual wide slide, 13.33 by 7.5 inches, so 144 units are an inch. */
const PER_INCH = 144;
const inches = (units: number) => units / PER_INCH;
/** PowerPoint counts type and line widths in points, 72 to the inch. */
const points = (units: number) => (units * 72) / PER_INCH;
const hex = (colour: string) => colour.slice(1).toUpperCase();

/** The typefaces a design uses that a computer may not have, by name. Empty when it uses only the safe ones. */
export function unsafeTypefaces(design: Design): string[] {
  const names = new Set<string>();
  for (const page of design.pages) {
    for (const piece of page.pieces) {
      if (piece.kind === "text" && piece.text.trim() !== "" && TYPEFACES[piece.font].group !== "safe") names.add(TYPEFACES[piece.font].name);
    }
  }
  return [...names].sort();
}

/**
 * Write every page of a design into a PowerPoint file as a slide. `picture`
 * gives each picture piece its picture; when it answers null, the picture is
 * left out, as when its file is gone.
 */
export async function addDesignSlides(file: SlideFile, design: Design, title: string, picture: (piece: PicturePiece) => Promise<SlidePicture | null>): Promise<void> {
  file.title = title;
  file.defineLayout({ name: "Catervas", width: inches(design.size.w), height: inches(design.size.h) });
  file.layout = "Catervas";
  for (const page of design.pages) {
    const slide = file.addSlide();
    slide.background = { color: hex(page.background) };
    for (const piece of page.pieces) {
      if (piece.kind === "text") {
        if (piece.text === "") continue;
        slide.addText(piece.text, {
          x: inches(piece.x),
          y: inches(piece.y),
          w: inches(piece.w),
          h: inches(textHeight(piece)),
          fontFace: TYPEFACES[piece.font].office,
          fontSize: points(piece.size),
          bold: piece.weight >= 700,
          color: hex(piece.color),
          align: piece.align,
          valign: "top",
          margin: 0,
          // An exact line height, as Catervas draws it, and not PowerPoint's own for the typeface.
          lineSpacing: points(piece.size * piece.lineHeight),
          wrap: true,
          fit: "none",
        });
      } else if (piece.kind === "shape") {
        const edge = piece.border && piece.borderWidth > 0 ? piece.borderWidth : 0;
        // Catervas draws a border inside the box; PowerPoint draws it half inside and half outside.
        const box = { x: piece.x + edge / 2, y: piece.y + edge / 2, w: Math.max(1, piece.w - edge), h: Math.max(1, piece.h - edge) };
        const round = piece.shape === "box" && piece.radius > 0;
        slide.addShape(piece.shape === "ellipse" ? "ellipse" : round ? "roundRect" : "rect", {
          x: inches(box.x),
          y: inches(box.y),
          w: inches(box.w),
          h: inches(box.h),
          fill: piece.fill ? { color: hex(piece.fill) } : { color: "FFFFFF", transparency: 100 },
          line: edge > 0 ? { color: hex(piece.border!), width: points(edge) } : { color: "FFFFFF", width: 0, transparency: 100 },
          rectRadius: round ? Math.min(1, piece.radius / (Math.min(box.w, box.h) / 2)) : undefined,
        });
      } else if (piece.kind === "line") {
        slide.addShape("line", {
          x: inches(Math.min(piece.x1, piece.x2)),
          y: inches(Math.min(piece.y1, piece.y2)),
          w: inches(Math.abs(piece.x2 - piece.x1)),
          h: inches(Math.abs(piece.y2 - piece.y1)),
          // A line that climbs from left to right is PowerPoint's falling line turned over.
          flipV: (piece.x2 - piece.x1) * (piece.y2 - piece.y1) < 0,
          line: { color: hex(piece.color), width: points(piece.thickness) },
        });
      } else {
        const given = await picture(piece);
        if (!given) continue;
        const data = given.data;
        const place = { x: inches(piece.x), y: inches(piece.y) };
        if (given.natural && given.natural.w > 0 && given.natural.h > 0) {
          // pptxgenjs reads the picture's own shape from w and h, and the box from sizing.
          const scale = inches(piece.w) / given.natural.w;
          slide.addImage({ data, ...place, w: given.natural.w * scale, h: given.natural.h * scale, sizing: { type: piece.fit === "fill" ? "cover" : "contain", w: inches(piece.w), h: inches(piece.h) } });
        } else {
          slide.addImage({ data, ...place, w: inches(piece.w), h: inches(piece.h) });
        }
      }
    }
  }
}
