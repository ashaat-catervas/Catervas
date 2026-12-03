// Writes packages/core/src/design-widths.ts: how wide each letter of each
// typeface a design can use is, at regular and bold weight, in thousandths of
// the type size. The daemon uses it to work out how tall a text box is without
// a browser. Run it again after adding a typeface: node scripts/make-design-widths.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fonts = path.join(root, "packages/web/node_modules");

/** The id a design stores, and where the typeface's file is. A variable file holds every weight. */
const TYPEFACES = [
  ["space-grotesk", "@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2"],
  ["geist", "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"],
  ["geist-mono", "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2"],
  ["inter", "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"],
  ["source-serif", "@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2"],
  ["playfair", "@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2"],
  ["dm-sans", "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2"],
  ["fraunces", "@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2"],
  ["archivo", "@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2"],
  ["jetbrains-mono", "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2"],
  ["arial", "@fontsource/arimo/files/arimo-latin-{weight}-normal.woff2"],
  ["times", "@fontsource/tinos/files/tinos-latin-{weight}-normal.woff2"],
  ["courier", "@fontsource/cousine/files/cousine-latin-{weight}-normal.woff2"],
];

const FIRST = 32;
const LAST = 126;

function widths(file, weight) {
  let font = fontkit.openSync(path.join(fonts, file.replace("{weight}", String(weight))));
  if (font.variationAxes?.wght) {
    const { min, max } = font.variationAxes.wght;
    font = font.getVariation({ wght: Math.min(max, Math.max(min, weight)) });
  }
  const out = [];
  for (let code = FIRST; code <= LAST; code++) {
    const glyph = font.glyphForCodePoint(code);
    out.push(Math.round((glyph.advanceWidth / font.unitsPerEm) * 1000));
  }
  return out;
}

const lines = [
  "// Made by scripts/make-design-widths.mjs from the typefaces Catervas carries. Do not edit by hand.",
  "",
  "/** How wide each letter is, from the space (32) to the tilde (126), in thousandths of the type size. */",
  "export const LETTER_WIDTHS: Record<string, { regular: number[]; bold: number[] }> = {",
];
for (const [id, file] of TYPEFACES) {
  lines.push(`  "${id}": {`, `    regular: [${widths(file, 400).join(",")}],`, `    bold: [${widths(file, 700).join(",")}],`, "  },");
}
lines.push("};", "");
fs.writeFileSync(path.join(root, "packages/core/src/design-widths.ts"), lines.join("\n"));
console.log(`Wrote the widths of ${TYPEFACES.length} typefaces.`);
