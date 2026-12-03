import { zipSync } from "fflate";
import { renderToStaticMarkup } from "react-dom/server";
import { TYPEFACES, type Design, type DesignPage, type TypefaceId } from "@catervas/core";
import { PageView } from "./DesignPage";

/**
 * Turning a design's pages into pictures. A page is drawn by the browser from
 * the same drawing the editor shows, with its typefaces and pictures placed
 * inside the drawing, so that nothing is fetched while it is drawn and the
 * picture matches the screen.
 */

// The files of every typeface, as addresses Catervas itself serves. Each has the
// plain Latin letters and the extended ones; other scripts are drawn with the
// computer's own typefaces in a picture.
const files = import.meta.glob<string>(
  [
    "/node_modules/@fontsource-variable/*/files/*-latin-wght-normal.woff2",
    "/node_modules/@fontsource-variable/*/files/*-latin-ext-wght-normal.woff2",
    "/node_modules/@fontsource/{arimo,tinos,cousine}/files/*-{latin,latin-ext}-{400,700}-normal.woff2",
  ],
  { query: "?url", import: "default" },
);

const LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT =
  "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

/** The folder each typeface's files are in, and whether one file holds every weight. */
const SOURCE: Record<TypefaceId, { folder: string; variable: boolean }> = {
  "space-grotesk": { folder: "space-grotesk", variable: true },
  geist: { folder: "geist", variable: true },
  "geist-mono": { folder: "geist-mono", variable: true },
  inter: { folder: "inter", variable: true },
  "source-serif": { folder: "source-serif-4", variable: true },
  playfair: { folder: "playfair-display", variable: true },
  "dm-sans": { folder: "dm-sans", variable: true },
  fraunces: { folder: "fraunces", variable: true },
  archivo: { folder: "archivo", variable: true },
  "jetbrains-mono": { folder: "jetbrains-mono", variable: true },
  arial: { folder: "arimo", variable: false },
  times: { folder: "tinos", variable: false },
  courier: { folder: "cousine", variable: false },
};

async function asDataUrl(address: string): Promise<string> {
  const response = await fetch(address);
  if (!response.ok) throw new Error("A file this slide needs could not be fetched.");
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("A file this slide needs could not be read."));
    reader.readAsDataURL(blob);
  });
}

const faces = new Map<TypefaceId, Promise<string>>();

/** The rules that give a drawing one typeface, with its files inside the rules. */
function faceRules(id: TypefaceId): Promise<string> {
  let rules = faces.get(id);
  if (!rules) {
    const { folder, variable } = SOURCE[id];
    const wanted = Object.entries(files).filter(([path]) => path.includes(`/${folder}/files/`));
    rules = Promise.all(
      wanted.map(async ([path, load]) => {
        const weight = variable ? "100 900" : path.includes("-700-") ? "700" : "400";
        const range = path.includes("latin-ext") ? LATIN_EXT : LATIN;
        return `@font-face{font-family:${TYPEFACES[id].css};font-style:normal;font-weight:${weight};src:url(${await asDataUrl(await load())}) format("woff2");unicode-range:${range};}`;
      }),
    ).then((all) => all.join(""));
    faces.set(id, rules);
  }
  return rules;
}

/** One page as a PNG picture, at full size or a multiple of it. */
export async function pagePicture(design: Design, page: DesignPage, pictureUrl: (fileId: string) => string, times = 1): Promise<Blob> {
  // Browsers draw dependably up to about 8000 pixels a side.
  const factor = Math.min(times, 8000 / Math.max(design.size.w, design.size.h));
  const used = new Set<TypefaceId>();
  const pictures = new Map<string, string>();
  for (const piece of page.pieces) {
    if (piece.kind === "text") used.add(piece.font);
    if (piece.kind === "picture" && !pictures.has(piece.file)) pictures.set(piece.file, await asDataUrl(pictureUrl(piece.file)));
  }
  const rules = (await Promise.all([...used].map(faceRules))).join("");
  const html = renderToStaticMarkup(<PageView page={page} size={design.size} scale={1} pictureUrl={(id) => pictures.get(id) ?? ""} />);
  // The drawing is XML, which is stricter than a web page, so the page is written out again in that form.
  const holder = new DOMParser().parseFromString(`<div xmlns="http://www.w3.org/1999/xhtml"><style>${rules}</style>${html}</div>`, "text/html").body.firstElementChild!;
  const markup = new XMLSerializer().serializeToString(holder);
  const { w, h } = design.size;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * factor}" height="${h * factor}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${markup}</foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  // The typefaces inside the drawing are read a moment after the drawing itself; drawing twice gives them that moment.
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * factor);
  canvas.height = Math.round(h * factor);
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  await new Promise((resolve) => setTimeout(resolve, 60));
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be made."))), "image/png"),
  );
}

/** A name fit for a file: no marks a computer refuses in file names. */
export function fileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Design";
}

export function download(blob: Blob, name: string): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Download a design as pictures: one PNG for one page, a zip of them for several. */
export async function downloadPictures(design: Design, name: string, pictureUrl: (fileId: string) => string, times = 1): Promise<void> {
  const base = fileName(name);
  if (design.pages.length === 1) {
    download(await pagePicture(design, design.pages[0]!, pictureUrl, times), `${base}.png`);
    return;
  }
  const entries: Record<string, Uint8Array> = {};
  for (const [index, page] of design.pages.entries()) {
    const picture = await pagePicture(design, page, pictureUrl, times);
    entries[`${base} ${String(index + 1).padStart(2, "0")}.png`] = new Uint8Array(await picture.arrayBuffer());
  }
  // Pictures are already packed tightly, so the zip only gathers them.
  download(new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: "application/zip" }), `${base}.zip`);
}
