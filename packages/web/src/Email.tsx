import {
  Archive,
  Clock,
  ExternalLink,
  Flag,
  Folder,
  Forward,
  Inbox,
  Paperclip,
  PenLine,
  Reply,
  ReplyAll,
  Search,
  Send,
  Settings2,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AgentDraftView, AgentView, GroupView, MailboxView, MailListItem, MailListView, MailMessageView } from "@catervas/daemon";
import { mayManagePeople } from "./people";
import { store, useCatervas } from "./store";
import { EmailSymbol } from "./placeSymbols";
import { Button, ConfirmButton, Switch } from "./ui";
import type { DomainMailView } from "@catervas/daemon";
import { AddDomain, AliasInbox, DomainSettings, DomainsSidebar, choiceExists, firstChoice, keepChoice, keptChoice, type EmailChoice } from "./EmailDomains";
import { checkedWords, fullWhen, isFolder, joinFirstPage, listKey, mailBoxes, rowPerson, safeEmailPage, splitAddresses, tagWords, whenWords, type MailBoxEntry } from "./emailView";

/*
 * The Email place of a workspace (owner, 26 November 2026; Outlook only for now). An Owner connects the workspace's
 * Outlook mailbox here once; then the place shows its folders, the emails of the one chosen, and the email opened,
 * with what agents did with it. A draft an agent wrote shows under the email it answers, and one an agent asked to
 * send waits there, and on Waiting on you, for the person's yes. The person writes their own emails in a box at the
 * bottom right. The Mailbox panel says which agents may use the mailbox and what they may do.
 *
 * What the place reads is kept while the dashboard is open (store.mail), so that leaving it and coming back shows
 * the same folder and email at once (owner, 27 November 2026). The store checks a kept mailbox for new email once a
 * minute in the background, whether the place is open or not, and also reads it again in the background when
 * something changes it through Catervas while the place is closed, so that coming back to the place reads nothing.
 */

type Filter = "all" | "unread" | "agents";

/** What the writing box is writing. */
type Compose =
  | { kind: "new" }
  | { kind: "reply" | "replyAll" | "forward"; message: MailMessageView }
  | { kind: "draft"; draft: AgentDraftView | MailMessageView; waiting: boolean };

export function EmailView({ group, agents }: { group: GroupView; agents: AgentView[] }) {
  const { emailChanges, mailChecks, people } = useCatervas();
  const owner = mayManagePeople(people[group.id]);
  const members = agents.filter((agent) => group.members.includes(agent.id));
  const changes = emailChanges[group.id] ?? 0;
  const checks = mailChecks[group.id] ?? 0;
  const [view, setView] = useState<MailboxView | null>(() => store.mail.view(group.id)?.value ?? null);

  // While the place is open, the store checks the mailbox for new email every minute; coming back reads nothing.
  useEffect(() => {
    if (!owner) return;
    store.showingMail(group.id);
    return () => store.showingMail(null);
  }, [group.id, owner]);

  // The kept mailbox shows at once. It is read only when it was never read or changed through Catervas since; a
  // check for new email in the background keeps it and moves `checks`, which shows it here without reading.
  useEffect(() => {
    if (!owner) return;
    const kept = store.mail.view(group.id);
    setView(kept?.value ?? null);
    if (kept && kept.at === changes) return;
    let current = true;
    const asked = Date.now();
    void store.loadMailbox(group.id).then((next) => {
      if (!next) return;
      store.mail.keepView(group.id, changes, next);
      if (store.mail.checked(group.id) === null) store.mail.keepChecked(group.id, asked);
      if (current) setView(next);
    });
    return () => {
      current = false;
    };
  }, [group.id, changes, checks, owner]);
  const keepView = (next: MailboxView) => {
    store.mail.keepView(group.id, changes, next);
    setView(next);
  };

  // Email with the workspace's own domains, read again whenever the stream says the mail changed.
  const [domains, setDomains] = useState<DomainMailView | null>(null);
  const [choice, setChosen] = useState<EmailChoice | null>(() => keptChoice(group.id));
  const setChoice = (next: EmailChoice) => {
    keepChoice(group.id, next);
    setChosen(next);
  };
  useEffect(() => {
    if (!owner) return;
    let current = true;
    void store.loadDomains(group.id).then((next) => {
      if (current && next) setDomains(next);
    });
    return () => {
      current = false;
    };
  }, [group.id, changes, owner]);
  useEffect(() => setChosen(keptChoice(group.id)), [group.id]);
  const shown: EmailChoice = choice !== null && choiceExists(domains, choice) ? choice : firstChoice(domains, view?.signedIn === true);

  if (!owner) {
    return (
      <Shell>
        <Empty title="Only Owners open this mailbox" text="Only an Owner of this workspace can open its mailbox. The mailbox belongs to the workspace, and its Owners look after it." />
      </Shell>
    );
  }
  const outlook = view !== null && (view.offered || view.signedIn);
  let right: ReactNode;
  if (shown.kind === "outlook") {
    right =
      view === null ? (
        <Shell><p className="text-[13px] text-ink-3">Reading…</p></Shell>
      ) : !view.offered && !view.signedIn ? (
        <Shell>
          <Empty title="Email cannot be connected here yet" text="This copy of Catervas has no app with Microsoft, so it cannot connect an Outlook mailbox." />
        </Shell>
      ) : !view.signedIn ? (
        <Connect group={group} view={view} />
      ) : (
        <Mailbox group={group} view={view} members={members} onView={keepView} changes={changes} checks={checks} />
      );
  } else if (domains === null) {
    right = <Shell><p className="text-[13px] text-ink-3">Reading…</p></Shell>;
  } else if (shown.kind === "add") {
    right = <AddDomain group={group} view={domains} onView={setDomains} onAdded={(id) => setChoice({ kind: "domain", id })} />;
  } else if (shown.kind === "domain") {
    right = <DomainSettings group={group} view={domains} domain={domains.domains.find((each) => each.id === shown.id)!} members={members} onView={setDomains} onChoose={setChoice} />;
  } else {
    right = <AliasInbox group={group} view={domains} aliasId={shown.id} members={members} changes={changes} onChoose={setChoice} />;
  }
  return (
    // On a phone the list of domains sits above the chosen domain or alias, not beside it.
    <div className="flex gap-4 max-sm:flex-col">
      <DomainsSidebar view={domains} choice={shown} onChoose={setChoice} outlook={outlook} />
      <div className="min-w-0 flex-1">{right}</div>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Email" className="space-y-3">
      <h2 className="font-display text-[18px] font-bold">Email</h2>
      {children}
    </section>
  );
}

function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[560px] flex-col items-center py-16 text-center">
      <span aria-hidden className="flex size-16 items-center justify-center rounded-2xl border border-line-mid bg-sunken">
        <EmailSymbol size={30} />
      </span>
      <h3 className="mt-4 font-display text-[22px] font-bold">{title}</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">{text}</p>
      {children}
    </div>
  );
}

/** Before a mailbox is connected: one way to connect, Outlook. */
function Connect({ group, view }: { group: GroupView; view: MailboxView }) {
  return (
    <Shell>
      <Empty
        title="Connect this workspace's mailbox"
        text="You read your email here, and the agents of this workspace can read it, write replies and, with your yes, send them. Each workspace connects its own mailbox, and no other workspace can see it."
      >
        {view.ended && (
          <p role="status" className="mt-4 text-[12.5px] text-fail-ink">
            Microsoft no longer accepts the earlier sign-in. Sign in again to read the mailbox.
          </p>
        )}
        <div className="mt-6 flex w-full items-center gap-3 rounded-xl border border-line-mid p-4 text-left">
          <OutlookMark />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-medium">Outlook</p>
            <p className="text-[12px] text-ink-3">A work, school or personal Microsoft account</p>
          </div>
          <Button variant="primary" onClick={() => void store.signInMailbox(group.id)}>
            Sign in with Microsoft
          </Button>
        </div>
        <p className="mt-4 text-[12px] text-ink-3">Only an Owner of the workspace can connect or disconnect the mailbox.</p>
      </Empty>
    </Shell>
  );
}

function OutlookMark() {
  return (
    <span aria-hidden className="flex size-[30px] shrink-0 items-center justify-center rounded-md bg-[#0a64c8] text-[13px] font-bold text-white">
      O
    </span>
  );
}

function Mailbox({
  group,
  view,
  members,
  onView,
  changes,
  checks,
}: {
  group: GroupView;
  view: MailboxView;
  members: AgentView[];
  onView: (view: MailboxView) => void;
  changes: number;
  checks: number;
}) {
  const boxes = useMemo(() => mailBoxes(view), [view]);
  // Coming back to the place opens the folder, the filter, the search and the email it showed last.
  const [last] = useState(() => store.mail.place(group.id));
  const [box, setBox] = useState<string>(() => (last.box !== null && boxes.some((each) => each.id === last.box) ? last.box : (boxes[0]?.id ?? "agent-drafts")));
  const restored = box === last.box;
  const [filter, setFilter] = useState<Filter>(() => (restored && (last.filter === "unread" || last.filter === "agents") ? last.filter : "all"));
  const [typed, setTyped] = useState(() => (restored ? last.search : ""));
  const [search, setSearch] = useState(() => (restored ? last.search : ""));
  const [openId, setOpenId] = useState<string | null>(() => (restored ? last.openId : null));
  const folder = isFolder(box);
  const key = listKey(box, folder ? filter : "all", folder ? search : "");
  const [list, setList] = useState<MailListView | null>(() => store.mail.list(group.id, key)?.value ?? null);
  const [more, setMore] = useState(false);
  const [message, setMessage] = useState<MailMessageView | null>(() => (openId === null ? null : (store.mail.message(group.id, openId)?.value ?? null)));
  const [compose, setCompose] = useState<Compose | null>(null);
  const [panel, setPanel] = useState(false);
  const entry = boxes.find((each) => each.id === box) ?? null;

  useEffect(
    () => store.mail.keepPlace(group.id, { box, filter: folder ? filter : "all", search: folder ? search : "", openId }),
    [group.id, box, filter, search, folder, openId],
  );

  // The kept list shows at once. It is read again when it was never read, when the mailbox changed through Catervas
  // since, or when it is older than the last check for new email, which reads only the list shown.
  useEffect(() => {
    const kept = store.mail.list(group.id, key);
    setList(kept?.value ?? null);
    if (store.mail.listFresh(group.id, key, changes)) return;
    let current = true;
    void store
      .loadMailList(group.id, box, folder ? { unread: filter === "unread", agents: filter === "agents", search } : {})
      .then((read) => {
        if (!read) return;
        const longer = joinFirstPage(read, store.mail.list(group.id, key), changes);
        store.mail.keepList(group.id, key, changes, longer);
        if (current) setList(longer);
      });
    return () => {
      current = false;
    };
  }, [group.id, key, box, filter, search, changes, checks, folder]);

  useEffect(() => {
    if (openId === null) {
      setMessage(null);
      return;
    }
    const kept = store.mail.message(group.id, openId);
    setMessage(kept?.value ?? null);
    if (kept && kept.at === changes) return;
    let current = true;
    void store.loadMailMessage(group.id, openId).then((read) => {
      if (read) store.mail.keepMessage(group.id, openId, changes, read);
      if (current) setMessage(read ?? kept?.value ?? null);
    });
    return () => {
      current = false;
    };
  }, [group.id, openId, changes]);

  const choose = (id: string) => {
    setBox(id);
    setOpenId(null);
    setFilter("all");
    setSearch("");
    setTyped("");
  };
  const readMore = async () => {
    if (!list?.next) return;
    setMore(true);
    const next = await store.loadMailList(group.id, box, { page: list.next });
    setMore(false);
    if (!next) return;
    const longer = { ...next, emails: [...list.emails, ...next.emails] };
    const kept = store.mail.list(group.id, key);
    store.mail.keepList(group.id, key, kept?.at ?? changes, longer, kept?.read);
    setList(longer);
  };
  const done = () => store.emailChanged(group.id);

  return (
    <section aria-label="Email" className="relative flex h-[calc(100vh-10rem)] min-h-[520px] flex-col">
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <h2 className="mr-1 font-display text-[18px] font-bold">{entry?.label ?? "Email"}</h2>
        {folder && (
          <form
            role="search"
            className="ml-2 flex h-8 w-[320px] max-w-full items-center gap-2 rounded-md border border-line-mid px-2.5 focus-within:border-line-strong"
            onSubmit={(event) => {
              event.preventDefault();
              setSearch(typed.trim());
              setOpenId(null);
            }}
          >
            <Search size={14} aria-hidden className="text-ink-3" />
            <input
              aria-label="Search email"
              placeholder="Search email"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-ink-3"
            />
            {search && (
              <button type="button" aria-label="Clear the search" className="text-ink-3 hover:text-ink" onClick={() => (setSearch(""), setTyped(""))}>
                <X size={13} aria-hidden />
              </button>
            )}
          </form>
        )}
        <span className="ml-auto" />
        <CheckedAt groupId={group.id} />
        <div className="relative">
          <Button dense icon={<Settings2 size={14} aria-hidden />} aria-expanded={panel} aria-haspopup="dialog" onClick={() => setPanel((was) => !was)}>
            Mailbox
          </Button>
          {panel && <MailboxPanel group={group} view={view} members={members} onView={onView} onClose={() => setPanel(false)} />}
        </div>
        <Button variant="primary" icon={<PenLine size={14} aria-hidden />} onClick={() => setCompose({ kind: "new" })}>
          New email
        </Button>
      </div>

      {view.note && (
        <p role="status" className="mb-3 rounded-md border border-line-mid bg-sunken px-3 py-2 text-[12.5px] text-ink-2">
          {view.note}
        </p>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-line">
        <Folders view={view} boxes={boxes} box={box} onChoose={choose} />
        <div className="flex w-[380px] min-w-[300px] shrink-0 flex-col border-r border-line">
          {folder && (
            <div role="group" aria-label="Show" className="flex gap-1.5 border-b border-line px-3 py-2">
              {(
                [
                  ["all", "All"],
                  ["unread", "Unread"],
                  ["agents", "Handled by agents"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={`rounded-full border px-2.5 py-0.5 text-[12px] transition-colors ${
                    filter === id ? "border-ink bg-ink text-canvas" : "border-line-mid text-ink-2 hover:bg-hover"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <MailList list={list} entry={entry} openId={openId} onOpen={setOpenId} />
          {list?.next && (
            <div className="border-t border-line p-2 text-center">
              <Button dense variant="quiet" aria-busy={more} onClick={() => void readMore()}>
                Show more
              </Button>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 overflow-y-auto">
          {message ? (
            <Reader
              group={group}
              message={message}
              members={members}
              onCompose={setCompose}
              onGone={() => {
                store.mail.forgetMessage(group.id, message.id);
                setOpenId(null);
                done();
              }}
            />
          ) : (
            <p className="p-8 text-center text-[13px] text-ink-3">{openId ? "Reading…" : "Choose an email to read it."}</p>
          )}
        </div>
      </div>

      {compose && (
        <ComposeBox
          key={JSON.stringify(compose.kind === "new" ? "new" : compose.kind === "draft" ? compose.draft.id : [compose.kind, compose.message.id])}
          group={group}
          from={view.account?.email ?? null}
          compose={compose}
          onClose={() => setCompose(null)}
          onDone={done}
        />
      )}
    </section>
  );
}

/** When the mailbox was last checked for new email, said again each minute. */
function CheckedAt({ groupId }: { groupId: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const words = checkedWords(store.mail.checked(groupId), now);
  return words ? <span className="text-[12px] text-ink-3">{words}</span> : null;
}

const BOX_ICON: Record<string, ReactNode> = {
  inbox: <Inbox size={15} aria-hidden />,
  "agent-drafts": <PenLine size={15} aria-hidden />,
  waiting: <Clock size={15} aria-hidden />,
  flagged: <Star size={15} aria-hidden />,
  sentitems: <Send size={15} aria-hidden />,
  archive: <Archive size={15} aria-hidden />,
  drafts: <PenLine size={15} aria-hidden />,
  deleteditems: <Trash2 size={15} aria-hidden />,
  junkemail: <Folder size={15} aria-hidden />,
};

function Folders({ view, boxes, box, onChoose }: { view: MailboxView; boxes: MailBoxEntry[]; box: string; onChoose: (id: string) => void }) {
  const row = (each: MailBoxEntry) => (
    <li key={each.id}>
      <button
        type="button"
        aria-current={box === each.id ? "page" : undefined}
        onClick={() => onChoose(each.id)}
        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
          box === each.id ? "bg-active font-medium text-ink" : "text-ink-2 hover:bg-hover"
        }`}
      >
        <span className="text-ink-3">{BOX_ICON[each.wellKnown ?? each.id] ?? <Folder size={15} aria-hidden />}</span>
        <span className="min-w-0 flex-1 truncate">{each.label}</span>
        {each.count > 0 && (
          <span className={`text-[11.5px] ${each.hot ? "rounded-full bg-wait-soft px-1.5 font-semibold text-wait-ink" : "text-ink-3"}`}>{each.count}</span>
        )}
      </button>
    </li>
  );
  const own = boxes.filter((each) => each.group === "own");
  const rest = boxes.filter((each) => each.group === "more");
  return (
    <nav aria-label="Folders" className="w-[220px] shrink-0 overflow-y-auto border-r border-line bg-sidebar p-2.5">
      <div className="mb-3 flex items-center gap-2 rounded-lg border border-line bg-surface p-2">
        <OutlookMark />
        <div className="min-w-0">
          <p className="text-[13px] font-medium">Outlook</p>
          <p className="truncate text-[11.5px] text-ink-3" title={view.account?.email ?? undefined}>
            {view.account?.email ?? view.account?.name ?? "Signed in"}
          </p>
        </div>
      </div>
      <ul className="space-y-0.5">{boxes.filter((each) => each.group === "main").map(row)}</ul>
      {own.length > 0 && (
        <>
          <p className="mx-2 mt-4 mb-1 text-[11px] tracking-wide text-ink-3 uppercase">Folders</p>
          <ul className="space-y-0.5">{own.map(row)}</ul>
        </>
      )}
      {rest.length > 0 && (
        <>
          <p className="mx-2 mt-4 mb-1 text-[11px] tracking-wide text-ink-3 uppercase">More</p>
          <ul className="space-y-0.5">{rest.map(row)}</ul>
        </>
      )}
    </nav>
  );
}

const TAG_LOOK: Record<string, string> = {
  read: "border border-line-mid bg-sunken text-ink-2",
  drafted: "bg-work-soft text-work-ink",
  waiting: "bg-wait-soft text-wait-ink",
  sent: "bg-run-soft text-run-ink",
};

function MailList({ list, entry, openId, onOpen }: { list: MailListView | null; entry: MailBoxEntry | null; openId: string | null; onOpen: (id: string) => void }) {
  if (list === null) return <p className="p-4 text-[13px] text-ink-3">Reading…</p>;
  if (list.emails.length === 0) {
    const words =
      list.box === "agent-drafts"
        ? "No agent has written a draft that waits here."
        : list.box === "waiting"
          ? "No email waits for your yes."
          : "There are no emails here.";
    return <p className="p-4 text-[13px] text-ink-3">{words}</p>;
  }
  return (
    <ul aria-label="Emails" className="min-h-0 flex-1 overflow-y-auto">
      {list.emails.map((email) => (
        <MailRow key={email.id} email={email} entry={entry} open={openId === email.id} onOpen={() => onOpen(email.id)} />
      ))}
    </ul>
  );
}

function MailRow({ email, entry, open, onOpen }: { email: MailListItem; entry: MailBoxEntry | null; open: boolean; onOpen: () => void }) {
  const unread = !email.read && !email.draft;
  return (
    <li className="border-b border-line">
      <button
        type="button"
        aria-current={open ? "true" : undefined}
        onClick={onOpen}
        className={`relative block w-full py-2.5 pr-3 pl-6 text-left transition-colors ${open ? "bg-active" : "hover:bg-hover"}`}
      >
        {unread && <span aria-label="Unread" className="absolute top-[17px] left-2.5 size-[7px] rounded-full bg-work" />}
        <span className="flex items-center gap-2">
          <span className={`min-w-0 flex-1 truncate text-[13px] ${unread ? "font-semibold" : ""}`}>{rowPerson(email, entry)}</span>
          {email.flagged && <Flag size={12} aria-label="Flagged" className="shrink-0 text-wait" />}
          {email.attachments && <Paperclip size={12} aria-label="Has attachments" className="shrink-0 text-ink-3" />}
          <span className="shrink-0 text-[11.5px] text-ink-3">{whenWords(email.at)}</span>
        </span>
        <span className={`mt-0.5 block truncate text-[13px] ${unread ? "font-semibold" : ""}`}>{email.subject}</span>
        <span className="mt-0.5 block truncate text-[12.5px] text-ink-3">{email.preview}</span>
        {email.tag && (
          <span className={`mt-1.5 inline-flex rounded px-1.5 py-px text-[11px] ${TAG_LOOK[email.tag.kind]}`}>{tagWords(email.tag)}</span>
        )}
      </button>
    </li>
  );
}

function Reader({
  group,
  message,
  members,
  onCompose,
  onGone,
}: {
  group: GroupView;
  message: MailMessageView;
  members: AgentView[];
  onCompose: (compose: Compose) => void;
  onGone: () => void;
}) {
  const person = (each: { name: string | null; email: string }) => (each.name ? `${each.name} <${each.email}>` : each.email);
  const sender = message.from;
  const ownDraft = message.draft && message.agentDraft?.id !== message.id;
  return (
    <article aria-label={message.subject} className="pb-10">
      <header className="border-b border-line px-7 pt-5 pb-3">
        <h3 className="mb-3 font-display text-[20px] font-bold">{message.subject}</h3>
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-active font-semibold text-ink-2">
            {(sender?.name ?? sender?.email ?? "?").slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 text-[13px]">
            <p className="truncate">
              <b>{sender?.name ?? sender?.email ?? "(unknown sender)"}</b>
              {sender?.name && <span className="text-ink-3"> &lt;{sender.email}&gt;</span>}
            </p>
            <p className="truncate text-[12px] text-ink-3">
              To {message.to.map(person).join(", ") || "nobody yet"}
              {message.cc.length > 0 && ` · Cc ${message.cc.map(person).join(", ")}`} · {fullWhen(message.at)}
            </p>
          </div>
        </div>
        {!message.draft && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            <Button dense icon={<Reply size={14} aria-hidden />} onClick={() => onCompose({ kind: "reply", message })}>
              Reply
            </Button>
            <Button dense icon={<ReplyAll size={14} aria-hidden />} onClick={() => onCompose({ kind: "replyAll", message })}>
              Reply all
            </Button>
            <Button dense icon={<Forward size={14} aria-hidden />} onClick={() => onCompose({ kind: "forward", message })}>
              Forward
            </Button>
            <Button
              dense
              icon={<Archive size={14} aria-hidden />}
              onClick={async () => {
                if (await store.archiveMail(group.id, message.id)) onGone();
              }}
            >
              Archive
            </Button>
            <Button
              dense
              variant="quiet"
              icon={<Flag size={14} aria-hidden />}
              aria-pressed={message.flagged}
              onClick={async () => {
                if (await store.markMail(group.id, message.id, { flagged: !message.flagged })) store.emailChanged(group.id);
              }}
            >
              {message.flagged ? "Flagged" : "Flag"}
            </Button>
            <span className="ml-auto" />
            <AskAgent group={group} message={message} members={members} />
          </div>
        )}
        {ownDraft && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            <Button dense variant="primary" icon={<PenLine size={14} aria-hidden />} onClick={() => onCompose({ kind: "draft", draft: message, waiting: false })}>
              Edit and send
            </Button>
            <ConfirmButton dense confirmLabel="Throw away" question="The draft goes to Deleted." onConfirm={async () => (await store.deleteMailDraft(group.id, message.id)) && onGone()}>
              Throw away
            </ConfirmButton>
          </div>
        )}
      </header>

      {message.readBy && (
        <p className="mx-7 mt-3 max-w-[760px] rounded-lg bg-sunken px-3 py-2 text-[12.5px] text-ink-2">
          <b>{message.readBy.agentName}</b> read this email on {fullWhen(new Date(message.readBy.at).toISOString())}.
        </p>
      )}

      {message.agentDraft && <AgentDraft group={group} draft={message.agentDraft} onCompose={onCompose} onGone={onGone} isThis={message.agentDraft.id === message.id} />}

      {!(message.agentDraft && message.agentDraft.id === message.id) && (
        <div className="px-7 pt-5">
          {message.html ? <EmailFrame html={message.html} /> : <p className="max-w-[760px] text-[14px] leading-relaxed whitespace-pre-wrap text-ink-2">{message.text}</p>}
          {message.attachmentList.length > 0 && (
            <ul aria-label="Attachments" className="mt-4 flex flex-wrap gap-2">
              {message.attachmentList.map((each) => (
                <li key={each.id} className="inline-flex items-center gap-2 rounded-lg border border-line-mid px-2.5 py-1.5 text-[12.5px]">
                  <Paperclip size={13} aria-hidden className="text-ink-3" />
                  <span className="font-medium">{each.name}</span>
                  <span className="text-ink-3">{sizeWords(each.size)}</span>
                </li>
              ))}
            </ul>
          )}
          {message.link && (
            <a href={message.link} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] text-ink-3 hover:text-ink">
              <ExternalLink size={12} aria-hidden /> Open in Outlook{message.attachmentList.length > 0 ? " to download the attachments" : ""}
            </a>
          )}
        </div>
      )}
    </article>
  );
}

/** An email's own page, shown in a frame that runs nothing and loads no pictures from the internet. */
function EmailFrame({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(240);
  const page = useMemo(() => safeEmailPage(html), [html]);
  return (
    <iframe
      ref={frame}
      title="The email's text"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={page}
      onLoad={() => {
        const body = frame.current?.contentDocument?.body;
        if (body) setHeight(Math.min(Math.max(body.scrollHeight + 16, 120), 4000));
      }}
      style={{ height }}
      className="w-full max-w-[860px] border-0 bg-white"
    />
  );
}

function sizeWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** A draft an agent wrote, under the email it answers: blue while it waits for the person, pink when the agent asked to send it. */
function AgentDraft({ group, draft, onCompose, onGone, isThis }: { group: GroupView; draft: AgentDraftView; onCompose: (compose: Compose) => void; onGone: () => void; isThis: boolean }) {
  const [busy, setBusy] = useState(false);
  const waiting = draft.waiting;
  const to = [...draft.to, ...draft.cc].map((each) => each.name ?? each.email).join(", ") || "nobody yet";
  const answer = async (choice: "Yes" | "No") => {
    if (!waiting) return;
    setBusy(true);
    await store.answerKanbanCard(group.id, waiting.cardId, { choices: [choice] });
    setBusy(false);
    store.emailChanged(group.id);
  };
  return (
    <section
      aria-label={waiting ? `${draft.agentName} wants to send this email` : `Draft by ${draft.agentName}`}
      className={`mx-7 mt-4 max-w-[760px] overflow-hidden rounded-xl border-[1.5px] ${waiting ? "border-wait" : "border-work"}`}
    >
      <p className={`flex items-center gap-2 px-3.5 py-2 text-[12.5px] font-medium ${waiting ? "bg-wait-soft text-wait-ink" : "bg-work-soft text-work-ink"}`}>
        <Sparkles size={13} aria-hidden />
        {waiting
          ? `${draft.agentName} wants to send this ${isThis ? "email" : "reply"}. It goes out only when you say yes.`
          : `${draft.agentName} wrote ${isThis ? "this draft" : "a reply"}. Nothing has been sent.`}
      </p>
      <div className="px-4 py-3 text-[13.5px] leading-relaxed text-ink-2">
        <p className="mb-2 text-[12px] text-ink-3">
          To {to} · {draft.subject}
        </p>
        <p className="whitespace-pre-wrap">{draft.text}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-3.5 py-2.5">
        {waiting ? (
          <>
            <Button variant="primary" aria-busy={busy} disabled={busy} onClick={() => void answer("Yes")}>
              Yes, send it
            </Button>
            <Button icon={<PenLine size={14} aria-hidden />} onClick={() => onCompose({ kind: "draft", draft, waiting: true })}>
              Edit first
            </Button>
            <Button variant="quiet" disabled={busy} onClick={() => void answer("No")}>
              No
            </Button>
            <span className="ml-auto text-[12px] text-ink-3">Also on Waiting on you</span>
          </>
        ) : (
          <>
            <Button
              variant="primary"
              icon={<Send size={14} aria-hidden />}
              aria-busy={busy}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const sent = await store.sendMailDraft(group.id, draft.id);
                setBusy(false);
                if (sent) (isThis ? onGone : () => store.emailChanged(group.id))();
              }}
            >
              Send
            </Button>
            <Button icon={<PenLine size={14} aria-hidden />} onClick={() => onCompose({ kind: "draft", draft, waiting: false })}>
              Edit
            </Button>
            <ConfirmButton
              confirmLabel="Throw away"
              question="The draft goes to Deleted."
              onConfirm={async () => {
                if (await store.deleteMailDraft(group.id, draft.id)) (isThis ? onGone : () => store.emailChanged(group.id))();
              }}
            >
              Throw away
            </ConfirmButton>
          </>
        )}
      </div>
    </section>
  );
}

/** Hand the email to an agent of the workspace, in a new conversation, to read it and draft a reply. */
function AskAgent({ group, message, members }: { group: GroupView; message: MailMessageView; members: AgentView[] }) {
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  if (members.length === 0) return null;
  const ask = async (agent: AgentView) => {
    setOpen(false);
    const from = message.from ? (message.from.name ?? message.from.email) : "an unknown sender";
    const text = `Please read the email "${message.subject}" from ${from} in this workspace's mailbox (its id is ${message.id}) with read_email, and write a reply to it as a draft with reply_to_email. Do not send it.`;
    const failed = await store.promptFromHome(agent.id, text);
    if (failed) setSaid(failed);
  };
  return (
    <div className="relative">
      <Button dense icon={<Sparkles size={14} aria-hidden />} aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((was) => !was)}>
        Ask an agent
      </Button>
      {open && (
        <ul role="menu" className="pop absolute top-full right-0 z-30 mt-1 w-[240px] p-1">
          {members.map((agent) => (
            <li key={agent.id} role="none">
              <button role="menuitem" type="button" className="w-full rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-hover" onClick={() => void ask(agent)}>
                {agent.name}: draft a reply
              </button>
            </li>
          ))}
        </ul>
      )}
      {said && (
        <p role="alert" className="absolute top-full right-0 mt-1 w-[260px] rounded-md bg-fail-soft px-2.5 py-1.5 text-[12px] text-fail-ink">
          {said}
        </p>
      )}
    </div>
  );
}

/** The writing box at the bottom right: a new email, a reply, a forward, or a draft being changed. */
function ComposeBox({ group, from, compose, onClose, onDone }: { group: GroupView; from: string | null; compose: Compose; onClose: () => void; onDone: () => void }) {
  const draft = compose.kind === "draft" ? compose.draft : null;
  const original = compose.kind === "reply" || compose.kind === "replyAll" || compose.kind === "forward" ? compose.message : null;
  const join = (list: Array<{ email: string }>) => list.map((each) => each.email).join(", ");
  const [to, setTo] = useState(() => (draft ? join(draft.to) : ""));
  const [cc, setCc] = useState(() => (draft ? join(draft.cc) : ""));
  const [subject, setSubject] = useState(() => (draft ? draft.subject : ""));
  const [body, setBody] = useState(() => (draft ? draft.text : ""));
  const [busy, setBusy] = useState(false);
  const replying = compose.kind === "reply" || compose.kind === "replyAll";
  const waiting = compose.kind === "draft" && compose.waiting;
  const title =
    compose.kind === "new"
      ? "New email"
      : compose.kind === "draft"
        ? "Change the draft"
        : compose.kind === "forward"
          ? `Forward "${original!.subject}"`
          : `Reply to ${original!.from?.name ?? original!.from?.email ?? "the sender"}`;
  const replyTo = replying && original ? [original.from, ...(compose.kind === "replyAll" ? [...original.to, ...original.cc] : [])].filter((each) => each && each.email !== from) : [];

  const go = async (send: boolean) => {
    setBusy(true);
    let ok: boolean;
    if (draft) {
      ok = await store.changeMailDraft(group.id, { id: draft.id, to: splitAddresses(to), cc: splitAddresses(cc), subject, body });
      if (ok && send) ok = await store.sendMailDraft(group.id, draft.id);
    } else {
      ok = await store.composeMail(group.id, {
        to: replying ? [] : splitAddresses(to),
        cc: splitAddresses(cc),
        ...(!replying && compose.kind !== "forward" && { subject }),
        body,
        ...(replying && { replyTo: original!.id, replyAll: compose.kind === "replyAll" }),
        ...(compose.kind === "forward" && { forward: original!.id }),
        send,
      });
    }
    setBusy(false);
    if (ok) {
      onDone();
      onClose();
    }
  };

  const field = (label: string, value: ReactNode) => (
    <label className="flex items-center gap-2.5 border-b border-line px-3.5 py-2 text-[13px] text-ink-3">
      <span className="w-14 shrink-0">{label}</span>
      {value}
    </label>
  );
  const input = (value: string, set: (value: string) => void, name: string, placeholder?: string) => (
    <input aria-label={name} value={value} placeholder={placeholder} onChange={(event) => set(event.target.value)} className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-3" />
  );

  return (
    <div role="dialog" aria-label={title} className="fixed right-6 bottom-0 z-40 w-[560px] max-w-[calc(100vw-2rem)] rounded-t-xl border border-line-mid bg-surface shadow-[0_12px_40px_rgb(20_22_26/0.18)]">
      <div className="flex items-center gap-2 rounded-t-xl bg-ink px-3.5 py-2.5 text-[13px] font-medium text-canvas">
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <button type="button" aria-label="Close" onClick={onClose} className="opacity-80 hover:opacity-100">
          <X size={15} aria-hidden />
        </button>
      </div>
      {from && field("From", <span className="truncate text-ink">{from} (Outlook)</span>)}
      {replying
        ? field("To", <span className="truncate text-ink">{replyTo.map((each) => each!.name ?? each!.email).join(", ")}</span>)
        : field("To", input(to, setTo, "To", "Addresses, separated by commas"))}
      {field("Cc", input(cc, setCc, "Cc"))}
      {!replying && compose.kind !== "forward" && field("Subject", input(subject, setSubject, "Subject"))}
      <textarea
        aria-label="The email's words"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        className="block h-[220px] w-full resize-none bg-transparent px-3.5 py-3 text-[13.5px] leading-relaxed text-ink outline-none"
        placeholder={compose.kind === "forward" ? "Add a note above the email" : "Write your email"}
      />
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-3.5 py-2.5">
        {waiting ? (
          <Button variant="primary" aria-busy={busy} disabled={busy} onClick={() => void go(false)}>
            Save changes
          </Button>
        ) : (
          <>
            <Button variant="primary" icon={<Send size={14} aria-hidden />} aria-busy={busy} disabled={busy} onClick={() => void go(true)}>
              Send
            </Button>
            <Button disabled={busy} onClick={() => void go(false)}>
              {draft ? "Save changes" : "Save as draft"}
            </Button>
          </>
        )}
        <span className="ml-auto text-[12px] text-ink-3">{waiting ? "Then answer yes to send it." : "Sent from Outlook"}</span>
      </div>
    </div>
  );
}

/** Which agents may use the mailbox, what they may do and which folders they read, and the sign-in. */
function MailboxPanel({ group, view, members, onView, onClose }: { group: GroupView; view: MailboxView; members: AgentView[]; onView: (view: MailboxView) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (press: MouseEvent) => {
      if (box.current && !box.current.parentElement?.contains(press.target as Node)) onClose();
    };
    const escape = (key: KeyboardEvent) => key.key === "Escape" && onClose();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [onClose]);
  const settings = view.settings;
  const change = async (next: Partial<MailboxView["settings"]>) => {
    const changed = await store.setMailboxSettings(group.id, next);
    if (changed) onView(changed);
  };
  const levels = [
    { id: "read", label: "Read only", text: "Agents can read and search, but not write." },
    { id: "draft", label: "Read and write drafts", text: "Agents can write drafts and replies. You send them, or say yes on Waiting on you." },
    { id: "send", label: "Read, write and send on their own", text: "Emails go out without asking you first." },
  ] as const;
  const own = view.folders.filter((each) => !each.wellKnown).map((each) => each.name);
  return (
    <div ref={box} role="dialog" aria-label="Mailbox" className="pop absolute top-full right-0 z-40 mt-1 w-[400px] max-w-[calc(100vw-2rem)] space-y-3 p-4">
      <div>
        <h3 className="font-display text-[15px] font-bold">Mailbox</h3>
        <p className="text-[12.5px] text-ink-3">Outlook · {view.account?.email ?? view.account?.name ?? "signed in"}</p>
        {!view.canSend && <p className="mt-1 text-[12px] text-fail-ink">This sign-in may not send email. Sign in again to allow it.</p>}
      </div>
      <fieldset>
        <legend className="mb-1 text-[13px] font-semibold">Which agents can use this mailbox</legend>
        {members.length === 0 ? (
          <p className="text-[12.5px] text-ink-3">This workspace has no agents yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {members.map((agent) => {
              const on = !settings.off.includes(agent.id);
              return (
                <li key={agent.id} className="flex items-center gap-2 text-[13px]">
                  <span className="min-w-0 flex-1 truncate">{agent.name}</span>
                  <Switch
                    on={on}
                    label={`${agent.name} can use the mailbox`}
                    onChange={(next) => void change({ off: next ? settings.off.filter((each) => each !== agent.id) : [...settings.off, agent.id] })}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="mb-1 text-[13px] font-semibold">What they may do</legend>
        {levels.map((level) => (
          <label key={level.id} className="flex items-start gap-2.5 border-t border-line py-2 text-[13px]">
            <input type="radio" name="level" className="mt-0.5 size-4" checked={settings.level === level.id} onChange={() => void change({ level: level.id })} />
            <span>
              {level.label}
              <span className="block text-[12px] text-ink-3">{level.text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="mb-1 text-[13px] font-semibold">Folders agents can read</legend>
        <label className="flex items-start gap-2.5 border-t border-line py-2 text-[13px]">
          <input type="radio" name="folders" className="mt-0.5 size-4" checked={settings.folders === "main"} onChange={() => void change({ folders: "main" })} />
          <span>Inbox, Drafts, Sent and Archive</span>
        </label>
        <label className="flex items-start gap-2.5 border-t border-line py-2 text-[13px]">
          <input type="radio" name="folders" className="mt-0.5 size-4" checked={settings.folders === "all"} onChange={() => void change({ folders: "all" })} />
          <span>
            Every folder
            {own.length > 0 && <span className="block text-[12px] text-ink-3">Also {own.slice(0, 4).join(", ")}{own.length > 4 ? " and more" : ""}</span>}
          </span>
        </label>
      </fieldset>
      <div className="flex flex-wrap gap-2 pt-1">
        <Button dense onClick={() => void store.signInMailbox(group.id)}>
          Sign in again
        </Button>
        <ConfirmButton
          dense
          variant="danger"
          confirmLabel="Disconnect"
          question="Catervas forgets the sign-in. Your email stays in Outlook."
          onConfirm={async () => {
            const next = await store.signOutMailbox(group.id);
            if (next) onView(next);
            onClose();
          }}
        >
          Disconnect
        </ConfirmButton>
      </div>
    </div>
  );
}
