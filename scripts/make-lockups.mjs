// Draws the word "Catervas" in the lockup files (docs/brand/lockup*.svg and their copies in site/public) from the
// headings typeface, Schibsted Grotesk Bold, at the dashboard's letter spacing of -0.02em. The word is drawn as
// shapes, so the files look the same on every computer whether or not the typeface is installed. The mark and the
// divider are left exactly as they are; only the word and the width of the picture change.
//
// Run it again after changing the headings typeface: node scripts/make-lockups.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fontFile = path.join(root, "packages/web/node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2");
const font = fontkit.openSync(fontFile).getVariation({ wght: 700 });

/** Where the word sits in each kind of lockup: the left edge of its first letter, its baseline and its cap height. */
const layouts = {
  horizontal: { left: 140.43, baseline: 81, cap: 62.4 },
  full: { left: 242, baseline: 112, cap: 84.3 },
};
const files = [
  ["docs/brand/lockup-horizontal.svg", "horizontal"],
  ["docs/brand/lockup-horizontal-light.svg", "horizontal"],
  ["docs/brand/lockup.svg", "full"],
  ["docs/brand/lockup-light.svg", "full"],
  ["site/public/lockup-horizontal.svg", "horizontal"],
  ["site/public/lockup-horizontal-light.svg", "horizontal"],
];

const round = (n) => Math.round(n * 100) / 100;

function word({ left, baseline, cap }) {
  const scale = cap / font.capHeight;
  const tracking = -0.02 * font.unitsPerEm;
  const run = font.layout("Catervas");
  const first = run.glyphs[0].bbox.minX;
  let pen = 0;
  let right = 0;
  const parts = [];
  run.glyphs.forEach((glyph, index) => {
    const x0 = left + (pen - first) * scale;
    const commands = glyph.path.commands.map(({ command, args }) => {
      const points = [];
      for (let i = 0; i < args.length; i += 2) points.push(`${round(x0 + args[i] * scale)} ${round(baseline - args[i + 1] * scale)}`);
      const letter = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" }[command];
      return letter + points.join(" ");
    });
    parts.push(commands.join(""));
    right = Math.max(right, x0 + glyph.bbox.maxX * scale);
    pen += run.positions[index].xAdvance + tracking;
  });
  return { d: parts.join(""), right: round(right) };
}

for (const [file, kind] of files) {
  const full = path.join(root, file);
  const svg = fs.readFileSync(full, "utf8");
  const { d, right } = word(layouts[kind]);
  const last = svg.lastIndexOf("<path ");
  const before = svg.slice(0, last);
  const fill = svg.slice(last).match(/fill="([^"]+)"/)[1];
  let next = `${before}<path fill="${fill}" d="${d}"/></svg>`;
  next = next.replace(/viewBox="0 -3 [0-9.]+ ([0-9.]+)" width="[0-9.]+"/, (_, height) => `viewBox="0 -3 ${right} ${height}" width="${right}"`);
  fs.writeFileSync(full, next);
  console.log(file, "width", right);
}
