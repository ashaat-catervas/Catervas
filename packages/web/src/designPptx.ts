import { addDesignSlides, type PicturePiece, type Design } from "@catervas/core";
import { download, fileName } from "./designExport";

export { unsafeTypefaces } from "@catervas/core";

/**
 * A design as a PowerPoint file, written by core's `addDesignSlides`, which
 * the workspace export uses too. The dashboard hands each picture over
 * already cut to its box with its corners rounded, so it looks in PowerPoint
 * as it does in Catervas.
 */

/**
 * A picture as it sits in its box: cut to fill it or shrunk to fit inside it,
 * with its corners rounded. PowerPoint is handed the result, so the picture
 * looks there as it does in Catervas.
 */
async function pictureInBox(piece: PicturePiece, address: string): Promise<string> {
  const image = new Image();
  image.src = address;
  await image.decode();
  // A drawing (SVG) may give no size of its own; then it is taken to be the size of its box.
  const natural = { w: image.naturalWidth || piece.w, h: image.naturalHeight || piece.h };
  const sharp = Math.min(3, Math.max(1, Math.max(natural.w / piece.w, natural.h / piece.h)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(piece.w * sharp));
  canvas.height = Math.max(1, Math.round(piece.h * sharp));
  const context = canvas.getContext("2d")!;
  const radius = Math.min(piece.radius, piece.w / 2, piece.h / 2) * sharp;
  if (radius > 0) {
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, radius);
    context.clip();
  }
  const fill = piece.fit === "fill";
  const ratio = fill ? Math.max(canvas.width / natural.w, canvas.height / natural.h) : Math.min(canvas.width / natural.w, canvas.height / natural.h);
  const w = natural.w * ratio;
  const h = natural.h * ratio;
  context.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  return canvas.toDataURL("image/png");
}

export async function powerPointFile(design: Design, title: string, pictureUrl: (fileId: string) => string): Promise<Blob> {
  // The library that writes the file is large, so it is fetched only when a PowerPoint file is asked for.
  const { default: PptxGenJS } = await import("pptxgenjs");
  const file = new PptxGenJS();
  await addDesignSlides(file, design, title, async (piece) => ({ data: await pictureInBox(piece, pictureUrl(piece.file)) }));
  return (await file.write({ outputType: "blob" })) as Blob;
}

export async function downloadPowerPoint(design: Design, name: string, pictureUrl: (fileId: string) => string): Promise<void> {
  download(await powerPointFile(design, name, pictureUrl), `${fileName(name)}.pptx`);
}
