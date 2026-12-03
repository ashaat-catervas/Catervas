/**
 * A message typed into an agent's chat box and not sent yet. Until 2026-11-25 it lived only in the box, so
 * leaving the chat (another tab, another agent, Home, a reload) threw it away. It is now kept in this browser
 * for each conversation, and put back in the box when the person returns. Sending it, or emptying the box,
 * forgets it. A draft left untouched for DRAFT_DAYS days is forgotten too, so that drafts of conversations
 * that were deleted do not pile up.
 *
 * Only the words are kept. Attached files are not, because they would have to be uploaded again.
 */
const KEY = "catervas.chat-drafts";
export const DRAFT_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

type Drafts = Record<string, { text: string; at: number }>;
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The draft of one conversation; a conversation not started yet has its own draft for each agent. */
export function chatDraftKey(agentId: string, sessionId: string | null): string {
  return `${agentId} ${sessionId ?? "new"}`;
}

export function readChatDraft(key: string, storage: DraftStorage | null = safeStorage(), now = Date.now()): string | null {
  const entry = load(storage)[key];
  if (!entry || now - entry.at > DRAFT_DAYS * DAY) return null;
  return entry.text;
}

/** Keep the words in the box, or forget them when the box is empty. */
export function keepChatDraft(key: string, text: string, storage: DraftStorage | null = safeStorage(), now = Date.now()): void {
  if (!storage) return;
  const drafts = load(storage);
  for (const [other, entry] of Object.entries(drafts)) if (now - entry.at > DRAFT_DAYS * DAY) delete drafts[other];
  if (text.trim() === "") delete drafts[key];
  else drafts[key] = { text, at: now };
  try {
    if (Object.keys(drafts).length === 0) storage.removeItem(KEY);
    else storage.setItem(KEY, JSON.stringify(drafts));
  } catch {
    // Storage can be full or blocked; the draft then lasts only while the box is open, as before.
  }
}

function load(storage: DraftStorage | null): Drafts {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const drafts: Drafts = {};
    for (const [key, entry] of Object.entries(parsed as Record<string, unknown>)) {
      const { text, at } = (entry ?? {}) as { text?: unknown; at?: unknown };
      if (typeof text === "string" && typeof at === "number") drafts[key] = { text, at };
    }
    return drafts;
  } catch {
    return {};
  }
}

function safeStorage(): DraftStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * The box's words together with the conversation they belong to. When the box is shown for another
 * conversation, it takes that conversation's draft, so words typed for one never land in the other.
 */
export interface BoxText {
  key: string;
  text: string;
}

export function boxTextFor(current: BoxText, key: string, read: (key: string) => string | null): BoxText {
  return current.key === key ? current : { key, text: read(key) ?? "" };
}
