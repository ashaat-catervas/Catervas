import type { MailFolder, MailListItem, MailListView, MailMessageView, MailTag, MailboxView } from "@catervas/daemon";

/*
 * The words and order of the Email place, kept apart from its screen so that they can be tested on their own.
 */

/** One entry of the Email place's list of folders: a folder of Outlook, or one of the place's own lists. */
export interface MailBoxEntry {
  /** A folder's id at Microsoft, or "agent-drafts", "waiting" or "flagged". */
  id: string;
  label: string;
  /** The number beside it: unread emails for a folder, or how many are in the list. */
  count: number;
  /** True when the number asks for the person's attention, as for emails waiting for their yes. */
  hot?: boolean;
  /** "main" for the lists at the top, "own" for the person's own folders, "more" for the rest. */
  group: "main" | "own" | "more";
  /** For a folder every mailbox has, the name Microsoft knows it by. */
  wellKnown?: string;
}

const FOLDER_LABEL: Record<string, string> = {
  inbox: "Inbox",
  drafts: "Drafts",
  sentitems: "Sent",
  archive: "Archive",
  deleteditems: "Deleted",
  junkemail: "Junk",
};

/** The folders and lists of the Email place, in the order it shows them. */
export function mailBoxes(view: Pick<MailboxView, "folders" | "counts">): MailBoxEntry[] {
  const known = (name: string) => view.folders.find((folder) => folder.wellKnown === name);
  const folderEntry = (folder: MailFolder | undefined, group: MailBoxEntry["group"], countUnread = true): MailBoxEntry[] =>
    folder
      ? [{ id: folder.id, label: folder.wellKnown ? (FOLDER_LABEL[folder.wellKnown] ?? folder.name) : folder.name, count: countUnread ? folder.unread : 0, group, ...(folder.wellKnown && { wellKnown: folder.wellKnown }) }]
      : [];
  return [
    ...folderEntry(known("inbox"), "main"),
    { id: "agent-drafts", label: "Drafts by agents", count: view.counts.agentDrafts, hot: view.counts.agentDrafts > 0, group: "main" },
    { id: "waiting", label: "Waiting to send", count: view.counts.waiting, hot: view.counts.waiting > 0, group: "main" },
    { id: "flagged", label: "Flagged", count: 0, group: "main" },
    ...folderEntry(known("sentitems"), "main", false),
    ...folderEntry(known("archive"), "main", false),
    ...view.folders.filter((folder) => !folder.wellKnown).flatMap((folder) => folderEntry(folder, "own")),
    ...folderEntry(known("drafts"), "more", false),
    ...folderEntry(known("deleteditems"), "more", false),
    ...folderEntry(known("junkemail"), "more"),
  ];
}

/** Whether a list of the Email place is one of Outlook's folders, which can be filtered and searched. */
export function isFolder(box: string): boolean {
  return box !== "agent-drafts" && box !== "waiting" && box !== "flagged";
}

/** When an email came, in a few words: the time today, the weekday this week, else the day. */
export function whenWords(at: string | null, now = new Date()): string {
  if (!at) return "";
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  const days = (now.getTime() - date.getTime()) / 86_400_000;
  if (days < 7 && days > 0) return date.toLocaleDateString(undefined, { weekday: "short" });
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
}

/** A full date and time, for the top of an open email. */
export function fullWhen(at: string | null): string {
  if (!at) return "";
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** The words of the small label that says what an agent did with an email. */
export function tagWords(tag: MailTag): string {
  switch (tag.kind) {
    case "read":
      return `Read by ${tag.agentName}`;
    case "drafted":
      return `Reply drafted by ${tag.agentName}`;
    case "waiting":
      return "Waiting for your yes";
    case "sent":
      return `Sent by ${tag.agentName}`;
  }
}

/** Who an email in a list is from, or for a draft or a sent email whom it is to. */
export function rowPerson(email: Pick<MailListItem, "from" | "to" | "draft">, box: { wellKnown?: string } | null): string {
  const showTo = email.draft || box?.wellKnown === "sentitems";
  if (showTo) {
    const to = email.to.map((each) => each.name ?? each.email);
    return to.length === 0 ? "(nobody yet)" : `To ${to.length > 2 ? `${to[0]} and ${to.length - 1} others` : to.join(", ")}`;
  }
  return email.from ? (email.from.name ?? email.from.email) : "(unknown sender)";
}

/** Addresses typed in one box, separated by commas, semicolons or spaces. */
export function splitAddresses(typed: string): string[] {
  return typed
    .split(/[,;\s]+/)
    .map((each) => each.trim())
    .filter((each) => each !== "");
}

/**
 * An email's text as Outlook keeps it, made safe to show in a frame that runs nothing: no scripts, no forms, and no
 * pictures from the internet, which senders use to learn when an email was opened. Pictures sent inside the email
 * itself are kept.
 */
export function safeEmailPage(html: string): string {
  const policy = "default-src 'none'; img-src data: cid:; style-src 'unsafe-inline'; font-src data:";
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><base target="_blank"><style>body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.55;color:#14161a;margin:0;padding:0;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>`;
}

/** One thing the Email place read, with the count of mailbox changes it was read at and when it was read. */
export interface Kept<T> {
  at: number;
  /** When it was read, as milliseconds since 1970. */
  read: number;
  value: T;
}

/** Where the person was in the Email place: the folder or list, what it shows, what was searched and the email open. */
export interface MailPlace {
  box: string | null;
  filter: string;
  search: string;
  openId: string | null;
}

/** What the store reads again in the background for one workspace's kept mail. */
export interface MailRefresh {
  /** True when a minute has passed since the last check: the folders and counts are read from Microsoft too. */
  fresh: boolean;
  /** True when the open email changed since it was read. */
  message: boolean;
}

/** What the Email place last showed of one workspace's mailbox. */
interface KeptMailbox {
  view: Kept<MailboxView> | null;
  lists: Map<string, Kept<MailListView>>;
  messages: Map<string, Kept<MailMessageView>>;
  place: MailPlace;
  checked: number | null;
}

/** How often the mailbox is checked for new email, in milliseconds. */
export const MAIL_CHECK_EVERY = 60_000;

/**
 * What the Email place read, kept while the dashboard is open, so that leaving the place and coming back shows
 * the mailbox at once instead of reading it from Microsoft again. Each thing kept carries the count of changes
 * to the mailbox it was read at (the store's emailChanges): it is fresh while that count stays the same. The count
 * moves when something changes the mailbox through Catervas, such as a reply sent or a draft an agent wrote.
 * Every minute the store checks a kept mailbox for new email in the background, whether the place is open or not,
 * and keeps what it read here, so the place shows it without reading anything when the person comes back.
 */
export class MailKeeper {
  private readonly boxes = new Map<string, KeptMailbox>();

  private of(groupId: string): KeptMailbox {
    let kept = this.boxes.get(groupId);
    if (!kept) {
      kept = { view: null, lists: new Map(), messages: new Map(), place: { box: null, filter: "all", search: "", openId: null }, checked: null };
      this.boxes.set(groupId, kept);
    }
    return kept;
  }

  /** The workspaces with a mailbox kept, which the store checks for new email. */
  groups(): string[] {
    return [...this.boxes.keys()];
  }

  view(groupId: string): Kept<MailboxView> | null {
    return this.of(groupId).view;
  }

  keepView(groupId: string, at: number, view: MailboxView, read = Date.now()): void {
    const kept = this.of(groupId);
    const before = kept.view?.value;
    // A mailbox still signed in that Microsoft did not answer for comes with a note and no folders or account. The
    // mailbox kept stays, with the note, rather than an empty place.
    if (before?.signedIn && failedRead(view)) {
      kept.view = { at, read, value: { ...before, note: view.note } };
      return;
    }
    // A mailbox signed out, or signed in to another account, keeps nothing it read before.
    if (before && (!view.signedIn || before.account?.email !== view.account?.email)) {
      kept.lists.clear();
      kept.messages.clear();
      kept.place = { box: null, filter: "all", search: "", openId: null };
    }
    kept.view = { at, read, value: view };
  }

  list(groupId: string, key: string): Kept<MailListView> | null {
    return this.of(groupId).lists.get(key) ?? null;
  }

  keepList(groupId: string, key: string, at: number, list: MailListView, read = Date.now()): void {
    this.of(groupId).lists.set(key, { at, read, value: list });
  }

  /**
   * Whether a kept list can be shown without reading it again: nothing changed through Catervas since it was read,
   * and it was read after the last check for new email. A list of another folder, which the check does not read,
   * is shown at once and read again in the background.
   */
  listFresh(groupId: string, key: string, changes: number): boolean {
    const kept = this.of(groupId);
    const list = kept.lists.get(key);
    return list !== undefined && list.at === changes && (kept.checked === null || list.read >= kept.checked);
  }

  message(groupId: string, id: string): Kept<MailMessageView> | null {
    return this.of(groupId).messages.get(id) ?? null;
  }

  keepMessage(groupId: string, id: string, at: number, message: MailMessageView, read = Date.now()): void {
    const messages = this.of(groupId).messages;
    messages.delete(id);
    messages.set(id, { at, read, value: message });
    // Only the emails opened last are kept, so that a long visit does not hold every email read.
    while (messages.size > KEPT_MESSAGES) messages.delete(messages.keys().next().value as string);
  }

  forgetMessage(groupId: string, id: string): void {
    this.of(groupId).messages.delete(id);
  }

  /** The folder, filter, search and email the place showed last, so that coming back opens the same ones. */
  place(groupId: string): MailPlace {
    return { ...this.of(groupId).place };
  }

  keepPlace(groupId: string, place: MailPlace): void {
    this.of(groupId).place = { ...place };
  }

  /** When the mailbox was last checked for new email, as milliseconds since 1970. */
  checked(groupId: string): number | null {
    return this.of(groupId).checked;
  }

  keepChecked(groupId: string, at: number): void {
    this.of(groupId).checked = at;
  }

  /**
   * What the store should read again for a workspace in the background, or null for nothing. A signed-in mailbox
   * is checked once a minute. While the place is not open, what it would show on coming back, which is the folder
   * list, the list it showed and the email open, is also read again as soon as it changed through Catervas, so that
   * coming back reads nothing. While the place is open it reads those itself.
   */
  due(groupId: string, changes: number, now: number, open: boolean): MailRefresh | null {
    const kept = this.boxes.get(groupId);
    if (!kept?.view?.value.signedIn) return null;
    const fresh = kept.checked === null || now - kept.checked >= MAIL_CHECK_EVERY;
    if (open) return fresh ? { fresh: true, message: false } : null;
    const { box, filter, search, openId } = kept.place;
    const list = box === null ? undefined : kept.lists.get(listKey(box, filter, search));
    const message = openId === null ? undefined : kept.messages.get(openId);
    const messageStale = message !== undefined && message.at !== changes;
    const stale = kept.view.at !== changes || (list !== undefined && list.at !== changes) || messageStale;
    return fresh || stale ? { fresh, message: messageStale } : null;
  }
}

/** Whether a read of the mailbox failed while its sign-in still holds: Microsoft did not answer, and a note says so. */
export function failedRead(view: MailboxView): boolean {
  return view.signedIn && view.note !== null && view.account === null;
}

/**
 * The first page of a list read again, joined to the emails the person had shown below it with "Read more", so that
 * a check for new email does not shorten the list being read. The emails below are kept only when the last email of
 * the new first page is among them; otherwise the list starts again from its first page.
 */
export function joinFirstPage(first: MailListView, kept: Kept<MailListView> | null, changes: number): MailListView {
  // After a change made through Catervas, the emails below may have changed too, so the list starts again.
  if (!kept || kept.at !== changes) return first;
  return joinPages(first, kept.value);
}

function joinPages(first: MailListView, kept: MailListView): MailListView {
  if (first.next === null || kept.emails.length <= first.emails.length) return first;
  const last = first.emails.at(-1);
  const at = last ? kept.emails.findIndex((email) => email.id === last.id) : -1;
  if (at < 0) return first;
  const shown = new Set(first.emails.map((email) => email.id));
  const below = kept.emails.slice(at + 1).filter((email) => !shown.has(email.id));
  return below.length === 0 ? first : { ...first, emails: [...first.emails, ...below], next: kept.next };
}

/** How many opened emails the Email place keeps for each workspace. */
const KEPT_MESSAGES = 50;

/** The key a list is kept under: the folder or list, what it shows, and what was searched. */
export function listKey(box: string, filter: string, search: string): string {
  return JSON.stringify([box, filter, search]);
}

/** Says when the mailbox was last read, such as "Checked just now" or "Checked 5 minutes ago". */
export function checkedWords(at: number | null, now = Date.now()): string {
  if (at === null) return "";
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "Checked just now";
  if (minutes === 1) return "Checked a minute ago";
  if (minutes < 60) return `Checked ${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  return hours === 1 ? "Checked an hour ago" : `Checked ${hours} hours ago`;
}
