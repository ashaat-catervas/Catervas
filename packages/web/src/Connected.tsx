import type { ConnectedPage, PageConnections } from "@catervas/daemon";
import { ChevronRight, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { columnShown, connectedCount, connectedOpen, connectedSummary, rememberConnectedOpen } from "./connected";
import { PageMark } from "./PageTree";
import { store, useCatervas } from "./store";
import { Button } from "./ui";
import { itemsOf } from "./workspaceItems";

/*
 * The "Connected" area of a page (connected pages, stage 3). One line under the header says what the page is
 * connected to; opened, four columns side by side above the text list the page it sits inside, the pages inside
 * it, the pages it links to and the pages linking to it. Open or closed is remembered in this browser. On a phone
 * the line is a button "Connected · 9" that opens a sheet from the bottom with the four lists one under another.
 */

/**
 * What a page is connected to, fetched again whenever the workspace's pages change: a page made, renamed, moved,
 * given an emoji or saved, by the owner or an agent, since any of these can change a link or a list.
 */
export function useConnections(groupId: string, pageId: string): PageConnections | null {
  const group = useCatervas().groups.find((each) => each.id === groupId);
  const pages = (group ? (itemsOf(group) ?? []) : []).filter((item) => item.kind === "page");
  const key = pages.map((page) => `${page.id}:${page.name}:${page.emoji ?? ""}:${page.parentId ?? ""}:${page.position ?? 0}:${page.updatedAt}`).join("|");
  const [connections, setConnections] = useState<{ pageId: string; value: PageConnections } | null>(null);
  useEffect(() => {
    if (pageId === "") return;
    let live = true;
    store
      .pageConnections(pageId)
      .then((value) => live && setConnections({ pageId, value }))
      .catch(() => {
        // The lists stay as they were; the next change fetches them again.
      });
    return () => {
      live = false;
    };
  }, [pageId, key]);
  return connections?.pageId === pageId ? connections.value : null;
}

/** Whether the "Connected" area is open, as last chosen in this browser, on any page. */
export function useConnectedOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(connectedOpen);
  return [
    open,
    (next: boolean) => {
      rememberConnectedOpen(next);
      setOpen(next);
    },
  ];
}

/** The line's left part: "Connected" and what it says when closed, or the phone's button. */
export function ConnectedLine({
  groupId,
  groupName,
  connections,
  open,
  onOpen,
}: {
  groupId: string;
  /** The workspace's name, for a page at its top level. */
  groupName: string;
  connections: PageConnections | null;
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const [sheet, setSheet] = useState(false);
  if (!connections) return <span className="min-w-0 flex-1" />;
  return (
    <div className="flex min-w-0 flex-1 items-center">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
        className="flex min-w-0 items-center gap-1.5 rounded-md py-0.5 pr-1.5 pl-0.5 text-left hover:bg-hover hover:text-ink max-md:hidden"
      >
        <ChevronRight size={13} aria-hidden className={`shrink-0 transition-transform duration-150 ${open ? "rotate-90" : ""}`} />
        <span className="shrink-0 font-medium text-ink-2">Connected</span>
        {/* The summary stays beside the word when the columns are open, as when they are closed. */}
        <span className="min-w-0 truncate">{connectedSummary(connections)}</span>
      </button>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setSheet(true)}
        className="flex h-8 items-center rounded-md px-2 font-medium text-ink-2 hover:bg-hover md:hidden"
      >
        Connected · {connectedCount(connections)}
      </button>
      {sheet && <ConnectedSheet groupId={groupId} groupName={groupName} connections={connections} onClose={() => setSheet(false)} />}
    </div>
  );
}

/** The four columns, side by side above the text, when the area is open. */
export function ConnectedColumns({
  groupId,
  groupName,
  connections,
  inline = false,
}: {
  groupId: string;
  groupName: string;
  connections: PageConnections;
  /** Under the title, inside the page's own column, rather than as a row of its own. */
  inline?: boolean;
}) {
  return (
    <section aria-label="Connected pages" className={inline ? "pt-2 max-md:hidden" : "catervas-doc-page mx-auto w-full px-2 pt-3 max-md:hidden md:px-6"}>
      <div className="grid grid-cols-4 gap-4 rounded-lg border border-line-mid bg-surface px-4 py-3">
        <Lists groupId={groupId} groupName={groupName} connections={connections} />
      </div>
    </section>
  );
}

function Lists({ groupId, groupName, connections, onOpened }: { groupId: string; groupName: string; connections: PageConnections; onOpened?: () => void }) {
  return (
    <>
      {/* A page at the top level is inside the workspace itself, which is said instead of "None". */}
      <Column groupId={groupId} title="Inside of" entries={connections.inside ? [connections.inside] : []} empty={`Top level of ${groupName}`} onOpened={onOpened} />
      <Column groupId={groupId} title="Pages inside" entries={connections.pagesInside} onOpened={onOpened} />
      <Column groupId={groupId} title="Links to" entries={connections.linksTo} onOpened={onOpened} />
      <Column groupId={groupId} title="Linked from" entries={connections.linkedFrom} onOpened={onOpened} />
    </>
  );
}

/** One list with its heading: five entries, then "and N more", which shows the rest; "None" when it is empty. */
function Column({
  groupId,
  title,
  entries,
  empty = "None",
  onOpened,
}: {
  groupId: string;
  title: string;
  entries: ConnectedPage[];
  empty?: string;
  onOpened?: () => void;
}) {
  const [all, setAll] = useState(false);
  const headingId = useId();
  const { shown, more } = columnShown(entries, all);
  return (
    <div className="min-w-0">
      <h3 id={headingId} className="mb-1 text-[12px] font-medium text-ink-3">
        {title}
      </h3>
      {entries.length === 0 ? (
        <p className="py-1 text-[13px] text-ink-3">{empty}</p>
      ) : (
        <ul aria-labelledby={headingId} className="space-y-0.5">
          {shown.map((page) => (
            <li key={page.id}>
              <button
                type="button"
                title={page.path.split("/").join(" / ")}
                onClick={() => {
                  onOpened?.();
                  store.showItem(groupId, page.id);
                }}
                className="flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-1 text-left text-[13px] text-ink-2 hover:bg-hover hover:text-ink pointer-coarse:h-11"
              >
                <span className="flex size-5 shrink-0 items-center justify-center">
                  <PageMark page={page} size={14} />
                </span>
                <span className="min-w-0 truncate">{page.name}</span>
              </button>
            </li>
          ))}
          {more > 0 && (
            <li>
              <button type="button" onClick={() => setAll(true)} className="h-7 rounded-md px-1 text-[12px] text-ink-3 hover:text-ink hover:underline pointer-coarse:h-11">
                and {more} more
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** On a phone: the four lists one under another, in a sheet that rises from the bottom of the screen. */
function ConnectedSheet({ groupId, groupName, connections, onClose }: { groupId: string; groupName: string; connections: PageConnections; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label="Connected pages"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
      className="m-0 mt-auto max-h-[80vh] w-full max-w-none rounded-t-xl border-t border-line bg-raised p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-black/50"
    >
      <div className="flex items-center justify-between px-4 pt-3 pb-1">
        <h2 className="text-[15px] font-semibold">Connected</h2>
        <Button variant="quiet" iconOnly aria-label="Close" title="Close" onClick={() => dialog.current?.close()}>
          <X size={16} aria-hidden />
        </Button>
      </div>
      <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-6">
        <Lists groupId={groupId} groupName={groupName} connections={connections} onOpened={() => dialog.current?.close()} />
      </div>
    </dialog>
  );
}
