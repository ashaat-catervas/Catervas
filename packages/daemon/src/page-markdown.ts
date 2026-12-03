import { randomBytes } from "node:crypto";
import type { Blockquote, List, ListItem, Nodes, PhrasingContent, Root, RootContent, Table, TableCell as MdTableCell } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown, gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import { gfm } from "micromark-extension-gfm";

/*
 * Turning a page's Markdown into blocks and blocks into Markdown (connected pages, stage 1,
 * 2026-11-18). The blocks are in the shape the dashboard's editor (BlockNote) keeps, so that the editor
 * loads them as they are, and agents keep reading and writing Markdown. Until then the daemon kept the
 * Markdown and threw the editor's blocks away whenever an agent wrote, so formatting Markdown cannot hold,
 * such as a coloured word, was lost from the whole page. Now only the blocks an agent changed are made
 * anew; see `keepUnchanged`.
 *
 * Markdown is read and written by mdast-util-from-markdown and mdast-util-to-markdown, with mdast-util-gfm and
 * micromark-extension-gfm for tables, check lists and struck-through text. All four are MIT.
 */

/** Inline text with its styles, as the editor keeps it. */
export interface StyledText {
  type: "text";
  text: string;
  styles: Record<string, unknown>;
}

/** A link inside a block's text. */
export interface LinkContent {
  type: "link";
  href: string;
  content: StyledText[];
}

/**
 * A link to another page inside a sentence (connected pages, stage 3). It is kept against the page itself, by its
 * id, so renaming or moving that page never breaks it. `name` is the page's name when the link was made, shown as
 * plain text should the page no longer be there. In an agent's Markdown it is the page's name, path or id between
 * double square brackets, such as [[Cloud plan]]. Read from Markdown it holds `ref`, what was written between the
 * brackets, until Catervas has found the page; a link whose page is not found is never stored as one.
 */
export interface PageLinkContent {
  type: "pageLink";
  props: { pageId: string; name?: string; ref?: string };
}

/**
 * A formula inside a sentence, written in LaTeX (inline formulas, 22 November 2026). In Markdown it is the LaTeX
 * between single dollar signs, such as `$E = mc^2$`; see `FORMULA` for when dollar signs make one.
 */
export interface FormulaContent {
  type: "formula";
  props: { latex: string };
}

export type InlineContent = StyledText | LinkContent | PageLinkContent | FormulaContent;

export interface TableCellContent {
  type: "tableCell";
  props?: Record<string, unknown>;
  content: InlineContent[];
}

export interface TableContent {
  type: "tableContent";
  columnWidths?: (number | null | undefined)[];
  headerRows?: number;
  headerCols?: number;
  rows: { cells: (TableCellContent | InlineContent[])[] }[];
}

/**
 * One block of a page. `raw` holds a line that has no block of its own to live in, such as a picture or
 * raw HTML, exactly as it was written, so that it is written back unchanged.
 */
export interface PageBlock {
  id?: string;
  type: string;
  props?: Record<string, unknown>;
  content?: InlineContent[] | TableContent | string;
  children?: PageBlock[];
  raw?: string;
}

/**
 * A page inside another (connected pages, stage 2) is a block of the kind "page" in its parent, marking where it
 * sits in the parent's text. In an agent's Markdown it is a line of its own: this mark, then the page's name, or
 * its id when two pages inside the same parent share the name, between double square brackets.
 */
export const INNER_PAGE_MARK = "↳";
const INNER_LINE = /^[ \t]*↳[ \t]*\[\[([^\]\n]+)\]\][ \t]*$/;

/** The block that marks where a page sits inside its parent. */
export function innerPageBlock(pageId: string, id: string = newBlockId()): PageBlock {
  return { id, type: "page", props: { pageId } };
}

/** The page a block of the kind "page" stands for. */
export function innerPageOf(block: PageBlock): string | null {
  return block.type === "page" && typeof block.props?.pageId === "string" ? block.props.pageId : null;
}

/**
 * What an inner page's line names, such as "Design" for the line "↳ [[Design]]", when a block is such a line
 * written as a paragraph of plain text; otherwise null.
 */
export function innerPageLine(block: PageBlock): string | null {
  if (block.type !== "paragraph" || !Array.isArray(block.content) || (block.children?.length ?? 0) > 0) return null;
  const runs = block.content;
  if (runs.length !== 1 || runs[0]!.type !== "text" || runs[0]!.styles.code === true) return null;
  const found = INNER_LINE.exec(runs[0]!.text);
  return found ? found[1]!.trim() : null;
}

/** A new block's id: short, because a long page has many blocks. */
export function newBlockId(): string {
  return randomBytes(8).toString("base64url");
}

// ---- Formulas -------------------------------------------------------------------------------------------------

/**
 * When dollar signs make a formula. A formula is LaTeX between two dollar signs on one line, where:
 * - the opening `$` is not written as `\$`, and is followed straight away by something other than a space;
 * - the closing `$` comes straight after something other than a space, and is not followed by a digit;
 * - there is something between them, and no other `$` unless it is written `\$`.
 * So "it costs $5 and $10" stays text (no closing `$` follows a non-space), and so do "$ x $" and "\$5". A `\$` is
 * always a plain dollar sign.
 */
export const FORMULA = /(?<![\\$])\$(?=[^\s$])((?:\\[^\n]|[^$\n\\])*?(?:\\[^\n]|[^\s$\\]))\$(?![\d$])/g;

/** What stands for a formula while the rest of the Markdown is read: characters no page uses. */
const MASK_START = "";
const MASK_END = "";
const MASKED = /(\d+)/g;

/** The formulas taken out of the Markdown being read, by number, as each was written with its dollar signs. */
let maskedFormulas: string[] = [];

/**
 * The Markdown with each formula put aside, so that the Markdown reader does not take a `*` or `_` inside one for
 * emphasis or a `\{` for an escape. Markdown that already holds the marks' characters is read as it is.
 */
function maskFormulas(markdown: string): string {
  maskedFormulas = [];
  if (markdown.includes(MASK_START) || markdown.includes(MASK_END) || !markdown.includes("$")) return markdown;
  return markdown.replace(FORMULA, (written) => `${MASK_START}${maskedFormulas.push(written) - 1}${MASK_END}`);
}

/** Text with each formula put back as it was written, for code and for lines kept as written. */
function unmask(text: string): string {
  return maskedFormulas.length === 0 ? text : text.replace(MASKED, (_all, index: string) => maskedFormulas[Number(index)] ?? "");
}

/** The pieces of a passage of text: plain text and formulas. */
function withFormulas(value: string): ({ text: string } | { latex: string })[] {
  if (maskedFormulas.length === 0 || !value.includes(MASK_START)) return [{ text: value }];
  const out: ({ text: string } | { latex: string })[] = [];
  let from = 0;
  for (const found of value.matchAll(MASKED)) {
    if (found.index > from) out.push({ text: value.slice(from, found.index) });
    const written = maskedFormulas[Number(found[1])] ?? "";
    out.push({ latex: written.slice(1, -1) });
    from = found.index + found[0].length;
  }
  if (from < value.length) out.push({ text: value.slice(from) });
  return out;
}

/**
 * A formula's LaTeX as it can be written back between dollar signs: on one line, without spaces at its ends, and with
 * any dollar sign inside written as `\$`.
 */
export function cleanLatex(latex: string): string {
  return latex.replace(/\s*\n\s*/g, " ").trim().replace(/(?<!\\)\$/g, "\\$");
}

// ---- Markdown into blocks --------------------------------------------------------------------------------

function parse(markdown: string): Root {
  return fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
}

/** The text of a node exactly as it was written in the Markdown. */
function source(node: Nodes, markdown: string): string {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  return start === undefined || end === undefined ? "" : unmask(markdown.slice(start, end));
}

/** A page link as written between double square brackets: anything but brackets and line breaks. */
const LINK = /\[\[([^\[\]\n]+)\]\]/g;

/**
 * The pieces of a passage of text: plain text and page links. A link counts only where the brackets were written as
 * they are in the Markdown, so text that says "[[X]]" with its brackets escaped, as Catervas writes such text, stays
 * text. The links in the text are matched in order with those written in its source.
 */
function withLinks(value: string, written: string): ({ text: string } | { ref: string })[] {
  const inSource = [...written.matchAll(/(?<!\\)\[\[([^\[\]\n]+)\]\]/g)].map((found) => found[1]!);
  const out: ({ text: string } | { ref: string })[] = [];
  let from = 0;
  let next = 0;
  for (const found of value.matchAll(LINK)) {
    const at = inSource.indexOf(found[1]!, next);
    if (at < 0) continue;
    next = at + 1;
    if (found.index > from) out.push({ text: value.slice(from, found.index) });
    out.push({ ref: found[1]!.trim() });
    from = found.index + found[0].length;
  }
  if (from < value.length) out.push({ text: value.slice(from) });
  return out;
}

function inline(nodes: PhrasingContent[], markdown: string, styles: Record<string, unknown> = {}, links = true): InlineContent[] {
  const out: InlineContent[] = [];
  const text = (value: string, with_: Record<string, unknown>) => {
    if (value === "") return;
    const last = out[out.length - 1];
    if (last?.type === "text" && sameStyles(last.styles, with_)) last.text += value;
    else out.push({ type: "text", text: value, styles: { ...with_ } });
  };
  const plain = (value: string) => {
    for (const piece of withFormulas(value)) {
      if ("text" in piece) text(piece.text, styles);
      // Inside a link to a website, a formula stays as it was written.
      else if (!links) text(`$${piece.latex}$`, styles);
      else out.push({ type: "formula", props: { latex: piece.latex } });
    }
  };
  for (const node of nodes) {
    switch (node.type) {
      case "text":
        if (!links || !node.value.includes("[[")) {
          plain(node.value);
          break;
        }
        for (const piece of withLinks(node.value, source(node, markdown))) {
          if ("text" in piece) plain(piece.text);
          else out.push({ type: "pageLink", props: { pageId: "", ref: unmask(piece.ref) } });
        }
        break;
      case "strong":
        out.push(...joinTo(out, inline(node.children, markdown, { ...styles, bold: true }, links)));
        break;
      case "emphasis":
        out.push(...joinTo(out, inline(node.children, markdown, { ...styles, italic: true }, links)));
        break;
      case "delete":
        out.push(...joinTo(out, inline(node.children, markdown, { ...styles, strike: true }, links)));
        break;
      case "inlineCode":
        // Code keeps no other style: the editor refuses a whole page whose code is also bold, italic or struck through.
        text(unmask(node.value), { code: true });
        break;
      case "break":
        text("\n", styles);
        break;
      case "link": {
        // A link to a website holds text only, so brackets inside it stay text. Code inside it becomes plain link
        // text, as the editor refuses a page with code inside a link.
        const content = inline(node.children, markdown, styles, false)
          .flatMap((each) => (each.type === "text" ? [each] : each.type === "link" ? each.content : []))
          .map(withoutCode);
        out.push({ type: "link", href: unmask(node.url), content });
        break;
      }
      default:
        // A picture, raw HTML or a footnote has no place in the editor's text, so it is kept as written.
        text(source(node, markdown), styles);
    }
  }
  return out;
}

/** Add runs to the end of a list, joining the first to the last one already there when their styles match. */
function joinTo(out: InlineContent[], runs: InlineContent[]): InlineContent[] {
  const last = out[out.length - 1];
  const first = runs[0];
  if (last?.type === "text" && first?.type === "text" && sameStyles(last.styles, first.styles)) {
    last.text += first.text;
    return runs.slice(1);
  }
  return runs;
}

function sameStyles(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) if ((a[key] ?? false) !== (b[key] ?? false)) return false;
  return true;
}

/** A block that keeps a line exactly as written, because it has no block of its own to live in. */
function kept(text: string): PageBlock {
  return { id: newBlockId(), type: "paragraph", content: text === "" ? [] : [{ type: "text", text, styles: {} }], raw: text };
}

function listItems(list: List, markdown: string): PageBlock[] {
  return list.children.map((item: ListItem, index) => {
    const type = list.ordered ? "numberedListItem" : typeof item.checked === "boolean" ? "checkListItem" : "bulletListItem";
    const [first, ...rest] = item.children;
    const block: PageBlock = { id: newBlockId(), type, content: [] };
    if (type === "checkListItem") block.props = { checked: item.checked === true };
    if (type === "numberedListItem" && index === 0 && typeof list.start === "number" && list.start !== 1) block.props = { start: list.start };
    let inner = rest;
    if (first?.type === "paragraph") block.content = inline(first.children, markdown);
    else if (first) inner = item.children;
    const children = inner.flatMap((child) => blocksOf(child, markdown));
    if (children.length > 0) block.children = children;
    return block;
  });
}

function quote(node: Blockquote, markdown: string): PageBlock[] {
  // The editor's quote holds one passage of text; a quote of several paragraphs becomes one quote for each.
  return node.children.map((child) =>
    child.type === "paragraph" ? { id: newBlockId(), type: "quote", content: inline(child.children, markdown) } : kept(source(child, markdown)),
  );
}

function table(node: Table, markdown: string): PageBlock {
  const align = node.align ?? [];
  const rows = node.children.map((row) => ({
    cells: row.children.map((cell: MdTableCell, column) => {
      const alignment = align[column];
      return {
        type: "tableCell" as const,
        ...(alignment && alignment !== "left" && { props: { textAlignment: alignment } }),
        content: inline(cell.children, markdown),
      };
    }),
  }));
  return { id: newBlockId(), type: "table", content: { type: "tableContent", headerRows: 1, rows } };
}

function blocksOf(node: RootContent, markdown: string): PageBlock[] {
  switch (node.type) {
    case "paragraph": {
      // Lines that each mark a page inside, such as "↳ [[Design]]", are one paragraph each, written as they are.
      const lines = source(node, markdown).split("\n");
      if (lines.every((line) => INNER_LINE.test(line))) {
        return lines.map((line) => ({
          id: newBlockId(),
          type: "paragraph",
          content: [{ type: "text" as const, text: `${INNER_PAGE_MARK} [[${INNER_LINE.exec(line)![1]!.trim()}]]`, styles: {} }],
        }));
      }
      // A paragraph holding a picture, raw HTML or a footnote is kept exactly as written, all of it.
      if (hasUnshown(node.children)) return [kept(source(node, markdown))];
      return [{ id: newBlockId(), type: "paragraph", content: inline(node.children, markdown) }];
    }
    case "heading":
      return [{ id: newBlockId(), type: "heading", props: { level: node.depth }, content: inline(node.children, markdown) }];
    case "list":
      return listItems(node, markdown);
    case "blockquote":
      return quote(node, markdown);
    case "code":
      return [{ id: newBlockId(), type: "codeBlock", props: { language: node.lang ?? "text" }, content: [{ type: "text", text: unmask(node.value), styles: {} }] }];
    case "thematicBreak":
      return [{ id: newBlockId(), type: "divider" }];
    case "table":
      return [table(node, markdown)];
    default:
      // Raw HTML, a link definition, a footnote: kept exactly as written.
      return [kept(source(node, markdown))];
  }
}

const SHOWN = new Set(["text", "strong", "emphasis", "delete", "inlineCode", "break", "link"]);

/** Whether a passage holds something the editor's text cannot show. */
function hasUnshown(nodes: PhrasingContent[]): boolean {
  return nodes.some((node) => !SHOWN.has(node.type) || ("children" in node && hasUnshown(node.children as PhrasingContent[])));
}

/** A page's Markdown as blocks. */
export function markdownToBlocks(markdown: string): PageBlock[] {
  const masked = maskFormulas(markdown);
  try {
    return parse(masked).children.flatMap((node) => blocksOf(node, masked));
  } finally {
    maskedFormulas = [];
  }
}

// ---- Blocks into Markdown --------------------------------------------------------------------------------

function textOf(content: PageBlock["content"]): InlineContent[] {
  if (typeof content === "string") return content === "" ? [] : [{ type: "text", text: content, styles: {} }];
  return Array.isArray(content) ? content : [];
}

/**
 * What a link to a page is written as between the double square brackets: the page's name, path or id, whichever
 * finds that page again. Null when the page is no longer there, and the link is written as its name in plain text.
 */
export type LinkLabel = (pageId: string) => string | null;

/**
 * A block's text without the spaces at its very end, which Markdown cannot show and would write as "&#x20;". The
 * editor leaves one there after a link it puts in, so that typing can carry on.
 */
function withoutEndSpaces(content: InlineContent[]): InlineContent[] {
  const last = content[content.length - 1];
  if (last?.type !== "text" || last.styles.code === true || !/[ \t]$/.test(last.text)) return content;
  const text = last.text.replace(/[ \t]+$/, "");
  return text === "" ? withoutEndSpaces(content.slice(0, -1)) : [...content.slice(0, -1), { ...last, text }];
}

function phrasing(given: InlineContent[], link: LinkLabel = (pageId) => pageId): PhrasingContent[] {
  const content = withoutEndSpaces(given);
  const out: PhrasingContent[] = [];
  const styled = (run: StyledText): PhrasingContent[] => {
    const parts = run.text.split("\n");
    const pieces: PhrasingContent[] = [];
    parts.forEach((part, index) => {
      if (index > 0) pieces.push({ type: "break" });
      if (part === "") return;
      let node: PhrasingContent = run.styles.code ? { type: "inlineCode", value: part } : textNode(part);
      if (run.styles.strike) node = { type: "delete", children: [node] };
      if (run.styles.italic) node = { type: "emphasis", children: [node] };
      if (run.styles.bold) node = { type: "strong", children: [node] };
      pieces.push(node);
    });
    return pieces;
  };
  for (const run of content) {
    if (run.type === "formula") {
      // Written as it is, so that the dollar signs and the LaTeX are not marked as plain text.
      const latex = cleanLatex(run.props.latex);
      if (latex !== "") out.push({ type: "html", value: `$${latex}$` });
    } else if (run.type === "link") out.push({ type: "link", url: run.href, children: run.content.flatMap(styled) });
    else if (run.type === "text") out.push(...styled(run));
    else if (run.type === "pageLink") {
      const label = run.props.pageId ? link(run.props.pageId) : null;
      // Written as it is, so that the brackets are not marked as plain text.
      if (label !== null) out.push({ type: "html", value: `[[${label}]]` });
      else if (run.props.name) out.push({ type: "text", value: run.props.name });
    }
  }
  return out;
}

/**
 * Plain text as Markdown. Text that would read back as a formula, such as "$x$" typed as plain words, is written with
 * its dollar signs as `\$` and Markdown's other marks escaped, so that it stays plain text. Other dollar signs, as in
 * prices, are left as they are.
 */
function textNode(value: string): PhrasingContent {
  FORMULA.lastIndex = 0;
  const looksLikeOne = FORMULA.test(value);
  FORMULA.lastIndex = 0;
  if (!looksLikeOne) return { type: "text", value };
  return { type: "html", value: value.replace(/[\\`*_[\]<>&$]/g, (char) => `\\${char}`) };
}

function cellsOf(row: TableContent["rows"][number]): InlineContent[][] {
  return row.cells.map((cell) => (Array.isArray(cell) ? cell : cell.content ?? []));
}

/** Whether a block still holds exactly the line it kept, so that the line is written back as it was. */
function stillKept(block: PageBlock): boolean {
  if (block.raw === undefined) return false;
  const runs = textOf(block.content);
  const text = runs.map((run) => (run.type === "text" ? run.text : "")).join("");
  return runs.every((run) => run.type === "text" && Object.keys(run.styles).length === 0) && text === block.raw;
}

function toNodes(blocks: PageBlock[], label: Labels): RootContent[] {
  const out: RootContent[] = [];
  let index = 0;
  while (index < blocks.length) {
    const block = blocks[index]!;
    const listKind = block.type === "bulletListItem" || block.type === "numberedListItem" || block.type === "checkListItem" || block.type === "toggleListItem";
    if (listKind) {
      // Items of the same kind side by side are one list.
      const kind = block.type === "toggleListItem" ? "bulletListItem" : block.type;
      const items: ListItem[] = [];
      const start = kind === "numberedListItem" && typeof block.props?.start === "number" ? block.props.start : null;
      while (index < blocks.length) {
        const next = blocks[index]!;
        const nextKind = next.type === "toggleListItem" ? "bulletListItem" : next.type;
        if (nextKind !== kind) break;
        items.push({
          type: "listItem",
          spread: false,
          checked: kind === "checkListItem" ? next.props?.checked === true : null,
          children: [{ type: "paragraph", children: phrasing(textOf(next.content), label.link) }, ...(toNodes(next.children ?? [], label) as ListItem["children"])],
        });
        index += 1;
      }
      out.push({ type: "list", ordered: kind === "numberedListItem", start: start ?? (kind === "numberedListItem" ? 1 : null), spread: false, children: items });
      continue;
    }
    index += 1;
    out.push(...nodesOf(block, label));
    // What sits inside a block that is not a list item follows it.
    if (block.children && block.children.length > 0) out.push(...toNodes(block.children, label));
  }
  return out;
}

function nodesOf(block: PageBlock, labels: Labels): RootContent[] {
  const label = labels.inner;
  const phrasing_ = (content: InlineContent[]) => phrasing(content, labels.link);
  if (stillKept(block)) return block.raw === "" ? [] : [{ type: "html", value: block.raw! }];
  switch (block.type) {
    case "page": {
      // Written as it is, so that the brackets are not marked as plain text.
      const pageId = innerPageOf(block);
      return pageId === null ? [] : [{ type: "html", value: `${INNER_PAGE_MARK} [[${label(pageId)}]]` }];
    }
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(block.props?.level ?? 1))) as 1 | 2 | 3 | 4 | 5 | 6;
      return [{ type: "heading", depth: level, children: phrasing_(textOf(block.content)) }];
    }
    case "quote":
      return [{ type: "blockquote", children: [{ type: "paragraph", children: phrasing_(textOf(block.content)) }] }];
    case "codeBlock": {
      const language = typeof block.props?.language === "string" && block.props.language !== "text" ? block.props.language : null;
      const value = textOf(block.content).map((run) => (run.type === "text" ? run.text : "")).join("");
      return [{ type: "code", lang: language, value }];
    }
    case "divider":
      return [{ type: "thematicBreak" }];
    case "table": {
      const content = block.content as TableContent | undefined;
      if (!content || content.type !== "tableContent" || content.rows.length === 0) return [];
      const first = content.rows[0]!.cells;
      const align = first.map((cell) => {
        const alignment = Array.isArray(cell) ? undefined : cell.props?.textAlignment;
        return alignment === "center" || alignment === "right" ? alignment : null;
      });
      return [
        {
          type: "table",
          align,
          children: content.rows.map((row) => ({
            type: "tableRow",
            children: cellsOf(row).map((cell) => ({ type: "tableCell", children: phrasing_(cell) })),
          })),
        },
      ];
    }
    case "image":
    case "video":
    case "audio":
    case "file": {
      // Kept for pages saved when the editor still offered them: written as a link to the file.
      const url = typeof block.props?.url === "string" ? block.props.url : "";
      const name = typeof block.props?.name === "string" && block.props.name !== "" ? block.props.name : url;
      return url === "" ? [] : [{ type: "paragraph", children: [{ type: "link", url, children: [{ type: "text", value: name }] }] }];
    }
    default: {
      const children = phrasing_(textOf(block.content));
      return children.length === 0 ? [] : [{ type: "paragraph", children }];
    }
  }
}

/** What a page inside is called in its parent's Markdown: its name, or its id where the name would not do. */
export type PageLabel = (pageId: string) => string;

interface Labels {
  inner: PageLabel;
  link: LinkLabel;
}

/**
 * A page's blocks as Markdown, written in one standard way. `label` says what to call each page inside, and `link`
 * what to write for each link to a page; without them, both are called by the page's id.
 */
export function blocksToMarkdown(blocks: PageBlock[], label: PageLabel = (pageId) => pageId, link: LinkLabel = (pageId) => pageId): string {
  const root: Root = { type: "root", children: toNodes(blocks, { inner: label, link }) };
  if (root.children.length === 0) return "";
  // Without the line break the writer puts at the end, as a document's Markdown was kept before.
  return toMarkdown(root, { extensions: [gfmToMarkdown()], bullet: "-", listItemIndent: "one", fences: true, rule: "-" }).replace(/\n+$/, "");
}

// ---- Keeping what an agent did not change ----------------------------------------------------------------

const PLAIN_STYLES = ["bold", "italic", "strike", "code"];

/** What of a block Markdown can hold: what an agent sees of it, and so all an agent can have changed. */
function shape(block: PageBlock): unknown {
  const runs = (content: InlineContent[]): unknown[] =>
    content.map((run) =>
      run.type === "link"
        ? { link: run.href, text: runs(run.content) }
        : run.type === "pageLink"
          ? { pageLink: run.props.pageId }
          : run.type === "formula"
            ? { formula: cleanLatex(run.props.latex) }
            : { text: run.text, styles: PLAIN_STYLES.filter((style) => run.styles[style] === true) },
    );
  const props: Record<string, unknown> = {};
  if (block.type === "heading") props.level = Number(block.props?.level ?? 1);
  if (block.type === "checkListItem") props.checked = block.props?.checked === true;
  if (block.type === "codeBlock") props.language = block.props?.language ?? "text";
  if (block.type === "page") props.pageId = innerPageOf(block);
  let content: unknown = null;
  if (block.type === "table") {
    const table = block.content as TableContent | undefined;
    content = table?.rows?.map((row) => cellsOf(row).map((cell) => runs(withoutEndSpaces(cell)))) ?? [];
  } else {
    content = runs(block.type === "codeBlock" ? textOf(block.content) : withoutEndSpaces(textOf(block.content)));
  }
  return { type: block.type === "toggleListItem" ? "bulletListItem" : block.type, props, content, children: (block.children ?? []).map(shape) };
}

/**
 * Blocks an agent wrote, with each one that says the same as a block of the page before kept as that
 * block, with its id and whatever Markdown cannot hold, such as a coloured word. Blocks are matched in order,
 * so a passage an agent moved is made anew.
 */
export function keepUnchanged(before: PageBlock[], after: PageBlock[]): PageBlock[] {
  const old = before.map((block) => ({ block, key: JSON.stringify(shape(block)) }));
  let from = 0;
  return after.map((block) => {
    const key = JSON.stringify(shape(block));
    for (let at = from; at < old.length; at++) {
      if (old[at]!.key === key) {
        from = at + 1;
        return old[at]!.block;
      }
    }
    return block;
  });
}

// ---- Links between pages -----------------------------------------------------------------------------------

/** Each run of a block's text, its table's cells included, changed by `change`, in every block and those inside. */
export function mapInline(blocks: PageBlock[], change: (run: InlineContent) => InlineContent[]): PageBlock[] {
  const each = (content: InlineContent[]): InlineContent[] => content.flatMap(change);
  return blocks.map((block) => {
    let content = block.content;
    if (Array.isArray(content)) content = each(content);
    else if (content && typeof content === "object" && content.type === "tableContent") {
      content = {
        ...content,
        rows: content.rows.map((row) => ({ ...row, cells: row.cells.map((cell) => (Array.isArray(cell) ? each(cell) : { ...cell, content: each(cell.content ?? []) })) })),
      };
    }
    const children = block.children ? mapInline(block.children, change) : undefined;
    return { ...block, ...(content !== undefined && { content }), ...(children && { children }) };
  });
}

// ---- What the editor accepts -------------------------------------------------------------------------------

/** A run of text that is not code, with its other styles. */
function withoutCode(run: StyledText): StyledText {
  if (run.styles?.code !== true) return run;
  const { code: _code, ...styles } = run.styles;
  return { ...run, styles };
}

/**
 * Blocks the editor accepts. The editor allows no other style on code, so it refuses a whole page that holds a run of
 * code that is also bold, italic, struck through or coloured, or that sits inside a link, and shows "This page could
 * not be shown". Such a run keeps only being code, and code inside a link becomes plain link text. Pages written
 * from Markdown before 3 December 2026 can hold such runs; `PageStore.repairCodeStyles` repairs them once.
 */
export function editorSafe(blocks: PageBlock[]): PageBlock[] {
  return mapInline(blocks, (run) => {
    if (run.type === "text" && run.styles?.code === true && Object.entries(run.styles).some(([key, value]) => key !== "code" && value !== false && value != null)) {
      return [{ ...run, styles: { code: true } }];
    }
    if (run.type === "link" && Array.isArray(run.content) && run.content.some((each) => each.styles?.code === true)) return [{ ...run, content: run.content.map(withoutCode) }];
    return [run];
  });
}

/** The pages a page's blocks link to, each once, in the order their first link sits in the text. */
export function pageLinksIn(blocks: PageBlock[]): string[] {
  const found: string[] = [];
  mapInline(blocks, (run) => {
    if (run.type === "pageLink" && run.props.pageId && !found.includes(run.props.pageId)) found.push(run.props.pageId);
    return [run];
  });
  return found;
}

/** A link read from Markdown whose page was not found, written back as the text it was. */
export function unfoundLinksAsText(blocks: PageBlock[]): PageBlock[] {
  return mapInline(blocks, (run) =>
    run.type === "pageLink" && !run.props.pageId ? [{ type: "text", text: `[[${run.props.ref ?? run.props.name ?? ""}]]`, styles: {} }] : [run],
  );
}
