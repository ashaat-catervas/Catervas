import { BlockNoteEditor, BlockNoteSchema, defaultBlockSpecs, defaultInlineContentSpecs, filterSuggestionItems, type PartialBlock } from "@blocknote/core";
import { SuggestionMenu } from "@blocknote/core/extensions";
import { en } from "@blocknote/core/locales";
import {
  createReactBlockSpec,
  createReactInlineContentSpec,
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
  type DefaultReactSuggestionItem,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import { FilePlus, Link2, Plus, Sigma } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import type { PageContent } from "@catervas/daemon";
import { newPageName, pageChoices } from "./connected";
import { editorSafe } from "./editorSafe";
import { typedFormula } from "./formula";
import { FormulaView } from "./FormulaView";
import { PageMark } from "./PageTree";
import { lineToMove, siblingsOf } from "./pageTree";
import { innerLinesChanged } from "./pageVersions";
import { store, useCatervas } from "./store";
import { useThemeMode } from "./themeMode";
import { itemsOf } from "./workspaceItems";

/**
 * A page inside this one, shown as a line of its own: its emoji and its name, underlined, in medium weight.
 * Pointing at it shades the whole line, so that it reads as a thing to open rather than as text; clicking opens
 * it. It is the editor's block of the kind "page", with the page's id, which the daemon keeps as the place the
 * inner page sits in its parent's text.
 */
function InnerPageLine({ pageId }: { pageId: string }) {
  const { groups } = useCatervas();
  let found: { groupId: string; page: NonNullable<ReturnType<typeof itemsOf>>[number] } | null = null;
  for (const group of groups) {
    const page = itemsOf(group)?.find((each) => each.id === pageId);
    if (page) found = { groupId: group.id, page };
  }
  if (!found) {
    const deleted = deletedPage(groups, pageId);
    if (deleted) {
      // A page in the Deleted list, as a line that was brought back with an earlier version or by Undo: greyed.
      return (
        <button
          type="button"
          contentEditable={false}
          className="catervas-inner-page flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-ink-3 hover:bg-active"
          onClick={() => store.showItem(deleted.groupId, pageId)}
        >
          <span className="flex size-5 shrink-0 items-center justify-center opacity-60">
            <PageMark page={deleted.page} size={16} />
          </span>
          <span className="min-w-0 truncate underline decoration-dashed underline-offset-4">{deleted.page.name}</span>
          <span className="text-[12px]">(deleted)</span>
        </button>
      );
    }
    return (
      <div className="catervas-inner-page flex items-center gap-2 px-1 py-1 text-ink-3" contentEditable={false}>
        A page that is no longer here
      </div>
    );
  }
  const { groupId, page } = found;
  return (
    <button
      type="button"
      contentEditable={false}
      // Pointing at it uses the stronger tone a selected row of the sidebar has, so that it reads as a thing to open.
      className="catervas-inner-page flex w-full items-center gap-2 rounded-md px-1 py-1 text-left font-medium hover:bg-active"
      onClick={() => store.showItem(groupId, page.id)}
    >
      <span className="flex size-5 shrink-0 items-center justify-center">
        <PageMark page={page} size={16} />
      </span>
      <span className="min-w-0 truncate underline decoration-line-strong underline-offset-4">{page.name}</span>
    </button>
  );
}

const innerPage = createReactBlockSpec(
  { type: "page", propSchema: { pageId: { default: "" } }, content: "none" },
  {
    render: ({ block }) => <InnerPageLine pageId={block.props.pageId} />,
    // Copied out of Catervas, an inner page reads as the line an agent writes for it.
    toExternalHTML: ({ block }) => <p>↳ [[{block.props.pageId}]]</p>,
  },
)();

/** A page in a workspace's Deleted list, with the workspace it is in, or null. */
function deletedPage(groups: ReturnType<typeof useCatervas>["groups"], pageId: string) {
  for (const group of groups) {
    const page = (group.deletedPages ?? []).find((each) => each.id === pageId);
    if (page) return { groupId: group.id, page };
  }
  return null;
}

/** A page of any workspace the dashboard knows, with the workspace it is in. */
function usePage(pageId: string) {
  const { groups } = useCatervas();
  for (const group of groups) {
    const page = itemsOf(group)?.find((each) => each.id === pageId && each.kind === "page");
    if (page) return { groupId: group.id, page };
  }
  return null;
}

/**
 * A link to a page inside a sentence (connected pages, stage 3): the page's emoji and its name, underlined, in the
 * colour of the text, so that it looks unlike a link to a website, which is blue and opens a new tab. Clicking it
 * opens the page. It follows the page by its id, so it shows the page's name as it is now. A link to a page that is
 * no longer there is its name in plain text.
 */
function PageLinkView({ pageId, name }: { pageId: string; name: string }) {
  const found = usePage(pageId);
  const { groups } = useCatervas();
  if (!found) {
    // A link to a page in the Deleted list is grey and dashed, and opens it read-only with "Bring back". Once the
    // page is removed for good, it is its name in plain text.
    const deleted = deletedPage(groups, pageId);
    if (!deleted) return <span className="catervas-page-link-gone">{name}</span>;
    return (
      <span
        role="link"
        title={`${deleted.page.name} is in the Deleted list`}
        aria-label={`${deleted.page.name}, deleted`}
        className="catervas-page-link-deleted cursor-pointer rounded-sm px-0.5 text-ink-3 hover:bg-hover"
        onClick={(event) => {
          event.preventDefault();
          store.showItem(deleted.groupId, pageId);
        }}
      >
        <span className="underline decoration-dashed decoration-line-strong underline-offset-4">{deleted.page.name}</span>
      </span>
    );
  }
  const { groupId, page } = found;
  return (
    <span
      role="link"
      title={`Open ${page.name}`}
      className="catervas-page-link cursor-pointer rounded-sm px-0.5 hover:bg-hover"
      onClick={(event) => {
        event.preventDefault();
        store.showItem(groupId, page.id);
      }}
    >
      <span className="mr-1 inline-flex translate-y-[2px]">
        <PageMark page={page} size={14} />
      </span>
      <span className="font-medium underline decoration-line-strong underline-offset-4">{page.name}</span>
    </span>
  );
}

const pageLink = createReactInlineContentSpec(
  { type: "pageLink", propSchema: { pageId: { default: "" }, name: { default: "" } }, content: "none" },
  {
    render: ({ inlineContent }) => <PageLinkView pageId={inlineContent.props.pageId} name={inlineContent.props.name} />,
    // Copied out of Catervas, a link reads as the page's name.
    toExternalHTML: ({ inlineContent }) => <span>{inlineContent.props.name}</span>,
  },
);

/**
 * A formula inside a sentence, kept as its LaTeX (inline formulas, 22 November 2026). In an agent's Markdown it is
 * the LaTeX between single dollar signs; copied out of Catervas it reads the same way.
 */
const formula = createReactInlineContentSpec(
  { type: "formula", propSchema: { latex: { default: "" } }, content: "none" },
  {
    render: ({ inlineContent, updateInlineContent, editor }) => (
      <FormulaView
        latex={inlineContent.props.latex}
        editable={editor.isEditable}
        onChange={(latex) => updateInlineContent({ type: "formula", props: { latex } })}
      />
    ),
    toExternalHTML: ({ inlineContent }) => <span>{`$${inlineContent.props.latex}$`}</span>,
  },
);

// Pictures, video, sound and files need somewhere to keep the files, which
// Catervas does not have yet, so those blocks are left out of the "/" menu.
const { image: _image, video: _video, audio: _audio, file: _file, ...blockSpecs } = defaultBlockSpecs;
const schema = BlockNoteSchema.create({ blockSpecs: { ...blockSpecs, page: innerPage }, inlineContentSpecs: { ...defaultInlineContentSpecs, pageLink, formula } });
type Editor = BlockNoteEditor<typeof schema.blockSchema, typeof schema.inlineContentSchema, typeof schema.styleSchema>;

/**
 * The editor's English words, with the check list renamed "Checklist" (2 December 2026). BlockNote calls it "Check
 * List" and finds it only by "check" or "list", so typing "/todo" or "/task" found nothing. In an agent's Markdown a
 * checklist item is "- [ ] words", and "- [x] words" when it is ticked.
 */
const dictionary = {
  ...en,
  slash_menu: {
    ...en.slash_menu,
    check_list: {
      ...en.slash_menu.check_list,
      title: "Checklist",
      subtext: "A list of items to tick as done",
      aliases: [...en.slash_menu.check_list.aliases, "todo", "to-do", "to do", "task", "tasks"],
    },
  },
};

/** The ids of the pages an editor shows lines for. */
function shownInner(editor: Editor): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of editor.document) if (block.type === "page" && block.props.pageId) out.set(block.props.pageId, block.id);
  return out;
}

/**
 * The rule that draws a blue line beside each changed block, found by the id the editor gives its block. The line is
 * the block's own left border, with the block moved left by as much, so its text stays where it was and nothing
 * around it can cut the line off.
 */
function changedLines(ids: string[]): string {
  const selector = ids.map((id) => `.catervas-doc .bn-block[data-id="${CSS.escape(id)}"] > .bn-block-content`).join(",\n");
  return `${selector} { margin-left: -14px; padding-left: 11px; border-left: 3px solid var(--color-changed); }`;
}

/** The name a page made with "Page inside" starts with, until the person renames it. */
const NEW_PAGE_NAME = "New page";

/**
 * A page, shown the way Notion shows one: blocks with a handle to drag them, a "/" menu to add one, and a
 * formatting bar over selected text. The pages inside it are lines of their own, where they sit in its text.
 *
 * The page is built from the editor's own blocks when the owner saved it last,
 * and from its Markdown when an agent did. Every save sends both.
 */
export default function PageEditor({
  content,
  onChange,
  label,
  groupId,
  pageId,
  editable = true,
  marked = [],
  compact = false,
}: {
  content: unknown;
  onChange: (read: () => PageContent) => void;
  /** The page's name, which a screen reader gives the editing area. */
  label?: string;
  groupId: string;
  pageId: string;
  /** False for a page that cannot be changed here: an earlier version, or a page in the Deleted list. */
  editable?: boolean;
  /**
   * The blocks changed since the owner last looked, by id, which get a blue line beside them. It was
   * built last in stage 4 so that it is easy to leave out.
   */
  marked?: string[];
  /**
   * For text that is not a page, such as a board card's description: no pages can be made inside it, and it takes
   * only the room its text needs. `pageId` is then the id of what the text belongs to.
   */
  compact?: boolean;
}) {
  const doc = content as PageContent;
  const savedBlocks = Array.isArray(doc.blocks) && doc.blocks.length > 0;
  // The editor refuses a whole page whose saved blocks it cannot hold, such as code inside bold text. Such blocks are
  // first made safe; should the editor still refuse them, the page is built from its Markdown instead, so that it is
  // shown rather than "This page could not be shown". Nothing is saved until the owner changes something.
  const { editor, fromBlocks } = useMemo(() => {
    if (savedBlocks) {
      try {
        const initialContent = editorSafe(doc.blocks as PartialBlock<typeof schema.blockSchema>[]);
        return { editor: BlockNoteEditor.create({ schema, initialContent, dictionary }), fromBlocks: true };
      } catch (error) {
        console.warn("The page's saved blocks could not be shown, so it is built from its Markdown.", error);
      }
    }
    return { editor: BlockNoteEditor.create({ schema, dictionary }), fromBlocks: false };
    // Built once, from what the page was opened with, as useCreateBlockNote does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const theme = useThemeMode();
  // Building the page from Markdown is not a change the owner made, so it is not saved.
  const building = useRef(false);

  useEffect(() => {
    if (fromBlocks || doc.markdown.trim() === "") return;
    building.current = true;
    try {
      editor.replaceBlocks(editor.document, editor.tryParseMarkdownToBlocks(doc.markdown));
    } catch {
      // Markdown the editor cannot read is shown as it is, one paragraph per line.
      editor.replaceBlocks(
        editor.document,
        doc.markdown.split("\n").map((line: string) => ({ type: "paragraph" as const, content: line })),
      );
    } finally {
      building.current = false;
    }
    // Built once, from what the page was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // The pages inside this one, as the workspace's list has them. When one is put inside, or moved away, while the
  // page is open (from the sidebar, or by an agent), its line comes or goes here too. Filing a page makes no new
  // version of its parent, so this is not a change the owner made and is not saved by itself.
  const group = useCatervas().groups.find((each) => each.id === groupId);
  const inside = group ? siblingsOf(itemsOf(group) ?? [], pageId).map((page) => page.id) : [];
  const insideKey = inside.join(" ");
  const knownInside = useRef<Set<string> | null>(null);
  // The inner pages' lines as the editor last showed them, so that a line the owner deletes deletes its page, and a
  // line Ctrl+Z brings back brings its page back (stage 4).
  const linesBefore = useRef<string[] | null>(null);
  useEffect(() => {
    linesBefore.current = [...shownInner(editor).keys()];
  }, [editor]);
  useEffect(() => {
    const now = new Set(inside);
    const before = knownInside.current;
    knownInside.current = now;
    if (before === null) return;
    const shown = shownInner(editor);
    const added = inside.filter((id) => !before.has(id) && !shown.has(id));
    const gone = [...before].filter((id) => !now.has(id) && shown.has(id)).map((id) => shown.get(id)!);
    building.current = true;
    try {
      if (gone.length > 0) editor.removeBlocks(gone);
      if (added.length > 0) {
        const last = editor.document[editor.document.length - 1];
        const lines = added.map((id) => ({ type: "page" as const, props: { pageId: id } }));
        if (last) editor.insertBlocks(lines, last, "after");
      }
      // A page dragged to another place among those inside moves its line here too, as the daemon moved it, so
      // that the next save keeps the new order.
      const step = lineToMove([...shownInner(editor).keys()].filter((id) => now.has(id)), inside);
      if (step) {
        const lines = shownInner(editor);
        const block = editor.getBlock(lines.get(step.id)!);
        if (block) {
          editor.removeBlocks([block]);
          const target = step.before !== null ? lines.get(step.before) : step.after !== null ? lines.get(step.after) : undefined;
          if (target) editor.insertBlocks([{ type: "page", props: { pageId: step.id } }], target, step.before !== null ? "before" : "after");
        }
      }
    } finally {
      building.current = false;
      linesBefore.current = [...shownInner(editor).keys()];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insideKey, editor]);

  /** A change by the owner: inner pages whose lines were deleted go to the Deleted list; lines brought back bring their pages back. */
  const watchLines = () => {
    const now = [...shownInner(editor).keys()];
    const before = linesBefore.current;
    linesBefore.current = now;
    if (before === null || !editable) return;
    const deletedIds = new Set((group?.deletedPages ?? []).map((each) => each.id));
    const { removed, returned } = innerLinesChanged(before, now, new Set(inside), deletedIds);
    if (removed.length > 0) {
      const names = removed.map((id) => itemsOf(group!)?.find((each) => each.id === id)?.name ?? "A page");
      void store.deletePages(removed, names);
    }
    if (returned.length > 0) {
      // Brought back by Ctrl+Z, or pasted here after being cut from another page, which moves it here.
      void store.undeletePages(returned).then((done) => {
        if (!done) return;
        const elsewhere = returned.filter((id) => (group?.deletedPages ?? []).find((each) => each.id === id)?.wasInside?.id !== pageId);
        for (const id of elsewhere) void store.movePageQuietly(id, pageId);
      });
    }
  };

  /** "Page inside": make a new page inside this one, and put its line where the "/" was typed. */
  const addPageInside = async () => {
    const at = editor.getTextCursorPosition().block;
    const made = await store.createPageInside(groupId, pageId, NEW_PAGE_NAME);
    if (!made) return;
    // The list of the pages inside may have brought its line in at the end already; it goes where the "/" was.
    const early = shownInner(editor).get(made.id);
    if (early) editor.removeBlocks([early]);
    const line = { type: "page" as const, props: { pageId: made.id } };
    const still = editor.getBlock(at.id);
    const empty = still && still.type === "paragraph" && Array.isArray(still.content) && still.content.length === 0;
    let placed;
    if (still && empty) placed = editor.updateBlock(still, line);
    else placed = editor.insertBlocks([line], still ?? editor.document[editor.document.length - 1]!, "after")[0]!;
    // Typing carries on in a line of text under it, which is made when the next line is not one.
    const next = editor.getNextBlock(placed);
    const typable = next && Array.isArray(next.content);
    const carryOn = typable ? next : editor.insertBlocks([{ type: "paragraph" }], placed, "after")[0]!;
    editor.setTextCursorPosition(carryOn, "start");
    editor.focus();
  };

  /** "Formula" in the "/" menu: an empty formula where the cursor is, with its LaTeX box open. */
  const insertFormula = () => {
    editor.insertInlineContent([{ type: "formula", props: { latex: "" } }, " "]);
  };

  /**
   * A formula typed as text, "$x^2$" followed by a space, becomes a formula, as the daemon reads one from an agent's
   * Markdown. Only just before the cursor and only in text the person is typing, so nothing else on the page changes.
   */
  const formulaTyped = () => {
    const view = editor.prosemirrorView;
    if (!view) return;
    const { $from, empty } = view.state.selection;
    if (!empty || $from.parent.type.spec.code) return;
    const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 500), $from.parentOffset, undefined, "\ufffc");
    const typed = typedFormula(before);
    const node = typed && view.state.schema.nodes.formula?.create({ latex: typed.latex });
    if (!typed || !node) return;
    const end = $from.pos - 1;
    view.dispatch(view.state.tr.replaceWith(end - (typed.length - 1), end, node));
  };

  /** Put a link to a page where the cursor is, with a space after it so that typing carries on. */
  const insertLink = (page: { id: string; name: string }) => {
    editor.insertInlineContent([{ type: "pageLink", props: { pageId: page.id, name: page.name } }, " "]);
    editor.focus();
  };

  /**
   * The pages "@" offers: those whose names hold what was typed after it, each with the path of the pages it sits
   * inside under its name, so that two pages of one name can be told apart. The last entry makes a new page inside
   * this one with the typed name, and links to it.
   */
  const pageItems = async (query: string): Promise<DefaultReactSuggestionItem[]> => {
    const items = group ? (itemsOf(group) ?? []) : [];
    // The menu tells its entries apart by their titles, so a second page of the same name gets an unseen mark added.
    const seen = new Map<string, number>();
    const found = pageChoices(items, query, pageId).map<DefaultReactSuggestionItem>((choice) => ({
      title: choice.page.name + "\u200b".repeat(seen.set(choice.page.name, (seen.get(choice.page.name) ?? -1) + 1).get(choice.page.name)!),
      subtext: choice.where,
      group: "Link to a page",
      icon: <PageMark page={choice.page} size={16} />,
      onItemClick: () => insertLink(choice.page),
    }));
    const name = newPageName(query);
    const make: DefaultReactSuggestionItem = {
      title: query.trim() === "" ? "New page" : `New page “${name}”`,
      subtext: "Inside this page, linked here",
      // Not "New page", which the menu would confuse with the entry of that title, as it tells them apart by name.
      group: "Make a page",
      icon: <Plus size={16} />,
      onItemClick: () =>
        void store.createPageInside(groupId, pageId, name).then((made) => {
          if (made) insertLink(made);
        }),
    };
    return compact ? found : [...found, make];
  };

  /** "Link to a page" in the "/" menu opens the same list of pages that "@" does. */
  const openPagePicker = () => {
    // After the "/" menu has closed.
    setTimeout(() => editor.getExtension(SuggestionMenu)?.openSuggestionMenu("@", { deleteTriggerCharacter: true, ignoreQueryLength: true }), 0);
  };

  const slashItems = async (query: string): Promise<DefaultReactSuggestionItem[]> => {
    const linkToPage: DefaultReactSuggestionItem = {
      title: "Link to a page",
      subtext: "A link to another page, inside the sentence",
      aliases: ["link", "mention", "@", "page link"],
      group: "Pages",
      icon: <Link2 size={18} />,
      onItemClick: openPagePicker,
    };
    const formulaItem: DefaultReactSuggestionItem = {
      title: "Formula",
      subtext: "A formula inside the sentence, written in LaTeX",
      aliases: ["formula", "math", "maths", "latex", "equation", "$"],
      // A group of its own at the end: the menu shows each group's entries together.
      group: "Formulas",
      icon: <Sigma size={18} />,
      onItemClick: insertFormula,
    };
    const pageInside: DefaultReactSuggestionItem = {
      title: "Page inside",
      subtext: "A new page inside this one, here",
      aliases: ["page", "subpage", "inner", "inside", "new page"],
      group: "Pages",
      icon: <FilePlus size={18} />,
      onItemClick: () => void addPageInside(),
    };
    return filterSuggestionItems([...(compact ? [] : [pageInside]), linkToPage, ...getDefaultReactSlashMenuItems(editor), formulaItem], query);
  };

  // The editing area is named for screen readers, which otherwise announce an unnamed text box.
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const area = sheet.current?.querySelector('[contenteditable="true"]');
    if (area && !area.getAttribute("aria-label")) area.setAttribute("aria-label", label ?? "Page");
  });

  return (
    <div ref={sheet} className={compact ? "catervas-doc w-full" : "catervas-doc catervas-doc-page mx-auto w-full flex-1 px-2 pt-3 pb-[30vh] md:px-6"}>
      {marked.length > 0 && <style>{changedLines(marked)}</style>}
      {/* The text sits on the page's own surface with no frame around it, as in Notion. Until 2026-11-19 it sat on a
          bordered sheet; the room left under the text lets its last lines be read in the middle of the screen. */}
      <div className={compact ? "catervas-doc-sheet min-h-16" : "catervas-doc-sheet min-h-[40vh]"}>
        <BlockNoteView
          editor={editor}
          theme={theme}
          slashMenu={false}
          editable={editable}
          onChange={() => {
            if (building.current || !editable) return;
            formulaTyped();
            watchLines();
            onChange(() => ({ markdown: editor.blocksToMarkdownLossy(editor.document), blocks: editor.document }));
          }}
        >
          <SuggestionMenuController triggerCharacter="/" getItems={slashItems} />
          <SuggestionMenuController
            triggerCharacter="@"
            getItems={pageItems}
            minQueryLength={0}
            // Only at the start of a word, so that an email address typed in a sentence opens nothing.
            shouldOpen={(tr) => {
              const at = tr.selection.$from;
              const before = at.parent.textBetween(Math.max(0, at.parentOffset - 1), at.parentOffset, undefined, "\ufffc");
              return before === "" || /\s/.test(before);
            }}
          />
        </BlockNoteView>
      </div>
    </div>
  );
}
