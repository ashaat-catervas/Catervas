/** Discord refuses a message longer than 2000 characters. This leaves room to close a code block. */
export const MESSAGE_LIMIT = 1900;

/** The longest language name that is kept when a code block is opened again in the next piece. */
const LANGUAGE_LIMIT = 20;
/** What closes a code block that is cut in two. */
const CLOSE = "\n```";

/**
 * Where the last code block in a text was opened, if it is still open at the
 * end: the language written after the three backticks, or an empty text. A
 * line that opens and closes a block by itself, like ```x```, changes nothing.
 */
function openFence(text: string): string | null {
  let open: string | null = null;
  for (const line of text.split("\n")) {
    if (!/^\s*```/.test(line)) continue;
    const fences = line.match(/```/g)!.length;
    if (fences % 2 === 0) continue;
    if (open !== null) {
      open = null;
      continue;
    }
    const word = /^\s*```([^\s`]*)/.exec(line)![1]!;
    open = word.length <= LANGUAGE_LIMIT && /^[\w+#.-]*$/.test(word) ? word : "";
  }
  return open;
}

/**
 * Cut a long text into pieces that each fit in one Discord message, whatever
 * the text is. A piece ends at the end of a line where it can, and a code
 * block that is cut in two is closed in one piece and opened again in the next.
 * Room is kept in every piece for the lines that close and open the block.
 */
export function splitMessage(text: string, limit = MESSAGE_LIMIT): string[] {
  const pieces: string[] = [];
  let rest = text;
  let opening = "";
  while (opening.length + rest.length > limit) {
    const room = Math.max(limit - opening.length - CLOSE.length, 1);
    let cut = rest.lastIndexOf("\n", room);
    if (cut < room / 2) cut = rest.lastIndexOf(" ", room);
    if (cut < room / 2) cut = room;
    let piece = opening + rest.slice(0, cut);
    rest = rest.slice(cut).replace(/^[\n ]/, "");
    const language = openFence(piece);
    if (language !== null) {
      piece += CLOSE;
      opening = `\`\`\`${language}\n`;
    } else {
      opening = "";
    }
    pieces.push(piece);
  }
  // A block that was only opened again, with nothing left to put in it, is not shown.
  if (rest.trim() !== "" || pieces.length === 0) pieces.push(opening + rest);
  return pieces;
}

/** A name Discord accepts for a channel, made from an agent's name. */
export function channelName(agentName: string): string {
  const name = agentName
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90);
  return name === "" ? "agent" : name;
}

/** One line of text, short enough to sit beside others. */
export function oneLine(text: string, limit = 150): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
}

/**
 * A message someone typed, shown as a quotation, cut into pieces that each fit
 * in one Discord message. Every line of every piece starts with the quotation
 * mark, also where a long line had to be cut. The heading goes in the first piece.
 */
export function quoteMessage(heading: string, text: string, limit = MESSAGE_LIMIT): string[] {
  const lines: string[] = [];
  for (const line of text.split("\n")) {
    const width = Math.max(limit - 2, 1);
    for (let at = 0; at === 0 || at < line.length; at += width) {
      lines.push(`> ${line.slice(at, at + width)}`);
    }
  }
  const pieces: string[] = [];
  let piece = heading;
  for (const line of lines) {
    const joined = piece === "" ? line : `${piece}\n${line}`;
    if (joined.length > limit && piece !== "") {
      pieces.push(piece);
      piece = line;
    } else {
      piece = joined;
    }
  }
  pieces.push(piece);
  return pieces;
}

/** A text cut down to fit in one message, with a note where something was left out. */
export function shorten(text: string, note: string, limit = MESSAGE_LIMIT): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, Math.max(limit - note.length - 1, 0)).trimEnd()} ${note}`;
}
