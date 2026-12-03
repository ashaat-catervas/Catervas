/**
 * A workspace's logo, as the dashboard prepares it. The person chooses any picture; the dashboard draws it inside a
 * square of LOGO_SIZE pixels, keeping its shape, and keeps that small copy as the text of a PNG (or of a WebP or JPEG
 * when the PNG is too large). The daemon refuses anything longer than LOGO_LIMIT characters or of another kind.
 */

/** The side of the square a logo is drawn into. The largest mark on the dashboard is 32 pixels, so this is sharp at four times that. */
export const LOGO_SIZE = 128;

/** As `LOGO_LIMIT` in `@catervas/core`: the longest a logo may be, as text. */
export const LOGO_TEXT_LIMIT = 64_000;

/** The pictures the logo chooser offers. A browser draws each of them; only the small copy is kept. */
export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml";

/** The largest picture a person may choose, before it is made small. */
export const LOGO_FILE_LIMIT = 10 * 1024 * 1024;

/**
 * Where a picture of `width` by `height` is drawn inside a square of `box` pixels: as large as it fits, keeping its
 * shape, in the middle. A picture smaller than the square is not made larger than twice its size, so it stays sharp.
 */
export function fitInside(width: number, height: number, box: number = LOGO_SIZE): { x: number; y: number; width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { x: 0, y: 0, width: box, height: box };
  const scale = Math.min(box / width, box / height, 2);
  const drawnWidth = Math.max(1, Math.round(width * scale));
  const drawnHeight = Math.max(1, Math.round(height * scale));
  return { x: Math.round((box - drawnWidth) / 2), y: Math.round((box - drawnHeight) / 2), width: drawnWidth, height: drawnHeight };
}

/** Whether a picture's text is one the daemon keeps as a logo: a PNG, JPEG or WebP, short enough. */
export function keepableLogo(text: string): boolean {
  return text.length <= LOGO_TEXT_LIMIT && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(text);
}

/** Why a chosen file cannot become a logo, in words for the person, or null when it can be tried. */
export function logoFileProblem(file: { type: string; size: number }): string | null {
  if (!LOGO_ACCEPT.split(",").includes(file.type)) return "Choose a PNG, JPEG, WebP, GIF or SVG picture.";
  if (file.size > LOGO_FILE_LIMIT) return "That picture is larger than 10 MB. Choose a smaller one.";
  return null;
}

/** Read a picture the person chose and make the small copy kept as the workspace's logo. */
export async function logoFromFile(file: File): Promise<string> {
  const problem = logoFileProblem(file);
  if (problem) throw new Error(problem);
  const address = URL.createObjectURL(file);
  try {
    const picture = await loadPicture(address);
    const canvas = document.createElement("canvas");
    canvas.width = LOGO_SIZE;
    canvas.height = LOGO_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not read the picture.");
    // An SVG without its own size reports none; it is drawn to fill the square.
    const place = fitInside(picture.naturalWidth, picture.naturalHeight);
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, place.x, place.y, place.width, place.height);
    // A PNG keeps sharp edges and a clear background; a photo is often smaller as WebP, and JPEG is the last try.
    for (const [kind, quality] of [["image/png", undefined], ["image/webp", 0.9], ["image/jpeg", 0.85]] as const) {
      const text = canvas.toDataURL(kind, quality);
      if (text.startsWith(`data:${kind};`) && keepableLogo(text)) return text;
    }
    throw new Error("That picture is too detailed to keep as a logo. Choose a simpler one.");
  } finally {
    URL.revokeObjectURL(address);
  }
}

function loadPicture(address: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const picture = new Image();
    picture.onload = () => resolve(picture);
    picture.onerror = () => reject(new Error("This picture could not be opened. Choose another one."));
    picture.src = address;
  });
}
