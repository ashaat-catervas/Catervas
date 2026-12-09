import { AtSign, Cloud, ExternalLink, Globe, Inbox, Mail, Paperclip, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { AgentView, CloudflareZone, DomainEmailList, DomainEmailView, DomainMailView, GroupView, MailDomainView } from "@catervas/daemon";
import { store } from "./store";
import { Button, ConfirmButton } from "./ui";

/*
 * Email with the workspace's own domains (owner, 5 December 2026). The Email place has a sidebar on the left that
 * lists every domain of the workspace with its aliases, and an "Add domain" button. An Owner signs the workspace in
 * to their own Cloudflare account, where the DNS of the domain already is; Catervas switches on Cloudflare's email
 * service for each domain and makes a rule for each alias. Each email reaches the place within seconds of arriving.
 * What a selected alias shows is its inbox, with the email open on the right.
 */

/** What the right side of the Email place shows. */
export type EmailChoice = { kind: "outlook" } | { kind: "add" } | { kind: "domain"; id: string } | { kind: "alias"; id: string };

export function sameChoice(a: EmailChoice, b: EmailChoice): boolean {
  return a.kind === b.kind && ("id" in a ? a.id : null) === ("id" in b ? b.id : null);
}

/**
 * The choice to show first: the first alias; else the Outlook mailbox when one is connected, so that a workspace
 * that reads Outlook here opens on it as before; else the place to add a domain.
 */
export function firstChoice(view: DomainMailView | null, outlookSignedIn = false): EmailChoice {
  const alias = view?.domains.flatMap((domain) => domain.aliases)[0];
  if (alias) return { kind: "alias", id: alias.id };
  return outlookSignedIn ? { kind: "outlook" } : { kind: "add" };
}

/**
 * The choice of each workspace while the dashboard is open, so that leaving the Email place and coming back shows
 * the same alias or the same Outlook folder at once (owner, 27 November 2026).
 */
const keptChoices = new Map<string, EmailChoice>();
export const keptChoice = (groupId: string): EmailChoice | null => keptChoices.get(groupId) ?? null;
export const keepChoice = (groupId: string, choice: EmailChoice): void => void keptChoices.set(groupId, choice);

/** Whether a choice still names something there. */
export function choiceExists(view: DomainMailView | null, choice: EmailChoice): boolean {
  if (choice.kind === "domain") return view?.domains.some((domain) => domain.id === choice.id) ?? false;
  if (choice.kind === "alias") return view?.domains.some((domain) => domain.aliases.some((alias) => alias.id === choice.id)) ?? false;
  return true;
}

const STATUS: Record<MailDomainView["status"], { words: string; dot: string }> = {
  ready: { words: "Ready", dot: "bg-run" },
  "setting-up": { words: "Setting up", dot: "bg-wait" },
  problem: { words: "Needs a look", dot: "bg-fail" },
};

/** The sidebar on the left of the Email place: the workspace's domains and their aliases. */
export function DomainsSidebar({
  view,
  choice,
  onChoose,
  outlook,
}: {
  view: DomainMailView | null;
  choice: EmailChoice;
  onChoose: (choice: EmailChoice) => void;
  /** Shown when this Catervas can connect an Outlook mailbox, or one is connected. */
  outlook: boolean;
}) {
  const item = (target: EmailChoice, content: ReactNode, label: string) => (
    <button
      type="button"
      aria-current={sameChoice(choice, target) ? "page" : undefined}
      aria-label={label}
      onClick={() => onChoose(target)}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
        sameChoice(choice, target) ? "bg-active font-medium text-ink" : "text-ink-2 hover:bg-hover"
      }`}
    >
      {content}
    </button>
  );
  return (
    <nav aria-label="Domains" className="flex h-[calc(100vh-10rem)] min-h-[520px] w-[240px] shrink-0 flex-col overflow-y-auto rounded-xl border border-line bg-sidebar p-2.5 max-sm:h-auto max-sm:max-h-[40vh] max-sm:min-h-0 max-sm:w-full">
      <p className="mx-2 mt-1 mb-2 text-[11px] tracking-wide text-ink-3 uppercase">Domains</p>
      {view === null ? (
        <p className="mx-2 text-[12.5px] text-ink-3">Reading…</p>
      ) : view.domains.length === 0 ? (
        <p className="mx-2 text-[12.5px] text-ink-3">No domain yet.</p>
      ) : (
        <ul className="space-y-2">
          {view.domains.map((domain) => (
            <li key={domain.id}>
              {item(
                { kind: "domain", id: domain.id },
                <>
                  <Globe size={15} aria-hidden className="shrink-0 text-ink-3" />
                  <span className="min-w-0 flex-1 truncate">{domain.name}</span>
                  <span title={STATUS[domain.status].words} className={`size-2 shrink-0 rounded-full ${STATUS[domain.status].dot}`} />
                </>,
                `${domain.name}, ${STATUS[domain.status].words}`,
              )}
              <ul className="mt-0.5 ml-3 space-y-0.5 border-l border-line pl-1.5">
                {domain.aliases.map((alias) => (
                  <li key={alias.id}>
                    {item(
                      { kind: "alias", id: alias.id },
                      <>
                        <AtSign size={13} aria-hidden className="shrink-0 text-ink-3" />
                        <span className="min-w-0 flex-1 truncate">{alias.address.split("@")[0]}</span>
                        {alias.unread > 0 && <span className="rounded-full bg-work-soft px-1.5 text-[11px] font-semibold text-work-ink">{alias.unread}</span>}
                      </>,
                      alias.address,
                    )}
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => onChoose({ kind: "domain", id: domain.id })}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[12.5px] text-ink-3 hover:bg-hover hover:text-ink-2"
                  >
                    <Plus size={13} aria-hidden /> New alias
                  </button>
                </li>
              </ul>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        {item({ kind: "add" }, <><Plus size={15} aria-hidden className="text-ink-3" /> Add domain</>, "Add domain")}
      </div>
      {outlook && (
        <div className="mt-3 border-t border-line pt-2">
          {item({ kind: "outlook" }, <><Inbox size={15} aria-hidden className="text-ink-3" /> Outlook mailbox</>, "Outlook mailbox")}
        </div>
      )}
    </nav>
  );
}

function Pane({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section aria-label={title} className="flex h-[calc(100vh-10rem)] min-h-[520px] flex-col">
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <h2 className="mr-1 font-display text-[18px] font-bold">{title}</h2>
        <span className="ml-auto" />
        {actions}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}

function Centered({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[560px] flex-col items-center py-12 text-center">
      <span aria-hidden className="flex size-16 items-center justify-center rounded-2xl border border-line-mid bg-sunken text-ink-2">
        {icon}
      </span>
      <h3 className="mt-4 font-display text-[22px] font-bold">{title}</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">{text}</p>
      {children}
    </div>
  );
}

/** Add a domain: sign in to Cloudflare first, then choose a domain of that account or type a subdomain of one. */
export function AddDomain({ group, view, onView, onAdded }: { group: GroupView; view: DomainMailView; onView: (view: DomainMailView) => void; onAdded: (domainId: string) => void }) {
  const [zones, setZones] = useState<CloudflareZone[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  useEffect(() => {
    if (!view.signedIn) return;
    let current = true;
    void store.loadZones(group.id).then((found) => {
      if (current && found) setZones(found.zones);
    });
    return () => {
      current = false;
    };
  }, [group.id, view.signedIn]);

  if (!view.offered) {
    return (
      <Pane title="Add domain">
        <Centered icon={<Cloud size={30} />} title="Cloudflare sign-in is not ready yet" text="Catervas's Cloudflare app is not set up on catervas.com yet, so this copy of Catervas cannot add a domain." />
      </Pane>
    );
  }
  if (!view.signedIn) {
    return (
      <Pane title="Add domain">
        <Centered
          icon={<Cloud size={30} />}
          title="Bring your own domain"
          text="Sign in to the Cloudflare account where the DNS of your domain is. Catervas switches on Cloudflare's email service for the domain and makes the aliases you add. Each email arrives here within seconds, and the agents you choose can read it."
        >
          {view.ended && (
            <p role="status" className="mt-4 text-[12.5px] text-fail-ink">
              Cloudflare no longer accepts the earlier sign-in. Sign in again to change domains and aliases. Mail still arrives.
            </p>
          )}
          <div className="mt-6">
            <Button variant="primary" onClick={() => void store.signInCloudflare(group.id)}>
              Sign in to Cloudflare
            </Button>
          </div>
          <p className="mt-4 text-[12px] text-ink-3">Only an Owner of the workspace can add domains. Receiving mail on Cloudflare is free.</p>
        </Centered>
      </Pane>
    );
  }
  const add = async (domain: string) => {
    setBusy(true);
    setRefused(null);
    const answer = await store.addDomain(group.id, domain);
    setBusy(false);
    if (answer.refused) setRefused(answer.refused);
    if (answer.view) {
      onView(answer.view);
      const added = answer.view.domains.find((each) => each.name === domain.trim().toLowerCase());
      if (added) onAdded(added.id);
    }
  };
  const taken = new Set(view.domains.map((domain) => domain.name));
  return (
    <Pane
      title="Add domain"
      actions={
        <ConfirmButton dense confirmLabel="Sign out of Cloudflare" question="Mail keeps arriving, but domains and aliases cannot change until you sign in again." onConfirm={() => void store.signOutCloudflare(group.id).then((next) => next && onView(next))}>
          Sign out of Cloudflare
        </ConfirmButton>
      }
    >
      <div className="max-w-[620px] space-y-5">
        <p role="note" className="rounded-md border border-wait/40 bg-wait-soft px-3 py-2 text-[12.5px] leading-relaxed text-wait-ink">
          Warning: Use a subdomain, such as agents.acme.com, for a domain that already receives mail through Google Workspace or Microsoft 365. Cloudflare's email
          service replaces the mail records of the domain, and the old mailboxes stop receiving mail. Catervas refuses such a domain to keep that mail safe.
        </p>
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() !== "") void add(name);
          }}
        >
          <input
            aria-label="Domain or subdomain"
            placeholder="agents.acme.com"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-9 min-w-0 flex-1 rounded-md border border-line-mid bg-surface px-3 text-[13.5px] outline-none focus:border-line-strong"
          />
          <Button variant="primary" type="submit" aria-busy={busy} disabled={busy || name.trim() === ""}>
            Add
          </Button>
        </form>
        {refused && (
          <p role="alert" className="rounded-md border border-fail/40 bg-fail-soft px-3 py-2 text-[12.5px] text-fail-ink">
            {refused}
          </p>
        )}
        <div>
          <p className="mb-2 text-[12px] text-ink-3">Domains in your Cloudflare account</p>
          {zones === null ? (
            <p className="text-[12.5px] text-ink-3">Reading…</p>
          ) : zones.length === 0 ? (
            <p className="text-[12.5px] text-ink-3">This Cloudflare account has no active domain. Add one in Cloudflare first.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {zones.map((zone) => (
                <li key={zone.id} className="flex items-center gap-3 px-3 py-2">
                  <Globe size={15} aria-hidden className="text-ink-3" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px]">{zone.name}</span>
                    <span className="block text-[11.5px] text-ink-3">{zone.accountName}</span>
                  </span>
                  <Button dense onClick={() => setName(`agents.${zone.name}`)}>
                    Use a subdomain
                  </Button>
                  <Button dense disabled={busy || taken.has(zone.name)} onClick={() => void add(zone.name)}>
                    {taken.has(zone.name) ? "Added" : "Add"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Pane>
  );
}

/** Who may read an alias: every agent of the workspace, or the ones chosen. */
function ReadersChooser({ members, readers, onChange }: { members: AgentView[]; readers: string[] | null; onChange: (readers: string[] | null) => void }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1 text-[12px] text-ink-3">Agents that read this alias</legend>
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" checked={readers === null} onChange={(event) => onChange(event.target.checked ? null : [])} />
        Every agent of the workspace, new ones too
      </label>
      {readers !== null &&
        members.map((agent) => (
          <label key={agent.id} className="ml-5 flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              checked={readers.includes(agent.id)}
              onChange={(event) => onChange(event.target.checked ? [...readers, agent.id] : readers.filter((each) => each !== agent.id))}
            />
            {agent.name}
          </label>
        ))}
    </fieldset>
  );
}

const readersWords = (readers: string[] | null, members: AgentView[]) =>
  readers === null
    ? "Every agent"
    : readers.length === 0
      ? "No agent"
      : readers.map((id) => members.find((agent) => agent.id === id)?.name ?? "a removed agent").join(", ");

/** One domain: its status, its aliases and who reads each, a new alias, and removing the domain. */
export function DomainSettings({
  group,
  view,
  domain,
  members,
  onView,
  onChoose,
}: {
  group: GroupView;
  view: DomainMailView;
  domain: MailDomainView;
  members: AgentView[];
  onView: (view: DomainMailView) => void;
  onChoose: (choice: EmailChoice) => void;
}) {
  const [name, setName] = useState("");
  const [readers, setReaders] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const addAlias = async () => {
    setBusy(true);
    setRefused(null);
    const answer = await store.addAlias(group.id, domain.id, name, readers);
    setBusy(false);
    if (answer.refused) setRefused(answer.refused);
    if (answer.view) {
      onView(answer.view);
      setName("");
      const made = answer.view.domains.find((each) => each.id === domain.id)?.aliases.find((alias) => alias.address === `${name.trim().toLowerCase()}@${domain.name}`);
      if (made) onChoose({ kind: "alias", id: made.id });
    }
  };

  return (
    <Pane
      title={domain.name}
      actions={
        <>
          {domain.status !== "ready" && view.signedIn && (
            <Button dense icon={<RefreshCw size={14} aria-hidden />} onClick={() => void store.checkDomains(group.id).then((next) => next && onView(next))}>
              Check again
            </Button>
          )}
          {view.signedIn && (
            <ConfirmButton
              dense
              variant="danger"
              confirmLabel={`Remove ${domain.name}`}
              question="Its aliases stop receiving mail, and the mail kept of them is deleted. Cloudflare's email service stays on for the domain."
              onConfirm={() =>
                void store.removeDomain(group.id, domain.id).then((next) => {
                  if (!next) return;
                  onView(next);
                  onChoose({ kind: "add" });
                })
              }
            >
              <Trash2 size={14} aria-hidden /> Remove domain
            </ConfirmButton>
          )}
        </>
      }
    >
      <div className="max-w-[640px] space-y-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-3">
          <span className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${STATUS[domain.status].dot}`} /> {STATUS[domain.status].words}
          </span>
          <span>Cloudflare account: {domain.accountName}</span>
          <span>{domain.live ? "Connected: mail arrives at once" : "Not connected now: mail waits in Catervas's mail service until Catervas connects"}</span>
        </div>
        {domain.confirm && <ConfirmAddress group={group} confirm={domain.confirm} onView={onView} />}
        {domain.status === "setting-up" && (
          <p role="status" className="text-[12.5px] text-ink-2">
            Cloudflare is writing the mail records of {domain.name}. This usually takes a few minutes.
          </p>
        )}
        {domain.note && (
          <p role="status" className="rounded-md border border-fail/40 bg-fail-soft px-3 py-2 text-[12.5px] text-fail-ink">
            {domain.note}
          </p>
        )}
        {!view.signedIn && (
          <p role="status" className="rounded-md border border-line-mid bg-sunken px-3 py-2 text-[12.5px] text-ink-2">
            Mail still arrives. Sign in to Cloudflare again to add or remove aliases.{" "}
            <button type="button" className="underline" onClick={() => void store.signInCloudflare(group.id)}>
              Sign in to Cloudflare
            </button>
          </p>
        )}

        <div>
          <h3 className="mb-2 text-[13px] font-semibold">Aliases</h3>
          {domain.aliases.length === 0 ? (
            <p className="text-[12.5px] text-ink-3">No alias yet. Add one below, such as support or billing.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {domain.aliases.map((alias) => (
                <li key={alias.id} className="px-3 py-2">
                  <div className="flex items-center gap-3">
                    <button type="button" className="min-w-0 flex-1 truncate text-left text-[13.5px] hover:underline" onClick={() => onChoose({ kind: "alias", id: alias.id })}>
                      {alias.address}
                    </button>
                    <span className="text-[12px] text-ink-3">{readersWords(alias.readers, members)}</span>
                    <Button dense variant="quiet" onClick={() => setEditing(editing === alias.id ? null : alias.id)}>
                      Agents
                    </Button>
                    {view.signedIn && (
                      <ConfirmButton
                        dense
                        aria-label={`Remove ${alias.address}`}
                        confirmLabel={`Remove ${alias.address}`}
                        question="Mail to this address is refused from now on, and the mail kept of it is deleted."
                        onConfirm={() => void store.removeAlias(group.id, alias.id).then((next) => next && onView(next))}
                      >
                        <Trash2 size={14} aria-hidden />
                      </ConfirmButton>
                    )}
                  </div>
                  {editing === alias.id && (
                    <div className="mt-2 rounded-md bg-sunken p-3">
                      <ReadersChooser members={members} readers={alias.readers} onChange={(next) => void store.setAliasReaders(group.id, alias.id, next).then((after) => after && onView(after))} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {view.signedIn && (
          <form
            className="space-y-3 rounded-lg border border-line p-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim() !== "") void addAlias();
            }}
          >
            <h3 className="text-[13px] font-semibold">New alias</h3>
            <div className="flex items-center gap-2">
              <input
                aria-label="Alias name"
                placeholder="support"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-9 w-[220px] rounded-md border border-line-mid bg-surface px-3 text-[13.5px] outline-none focus:border-line-strong"
              />
              <span className="text-[13.5px] text-ink-3">@{domain.name}</span>
            </div>
            <ReadersChooser members={members} readers={readers} onChange={setReaders} />
            {refused && (
              <p role="alert" className="text-[12.5px] text-fail-ink">
                {refused}
              </p>
            )}
            <Button variant="primary" type="submit" aria-busy={busy} disabled={busy || name.trim() === "" || domain.status === "problem" || domain.confirm !== null}>
              Add alias
            </Button>
          </form>
        )}
      </div>
    </Pane>
  );
}

/**
 * The one step only the person can do: open Cloudflare's confirmation link for the workspace's Catervas address.
 * Cloudflare's check for robots keeps Catervas from opening it. Aliases can be added once Cloudflare says it is done.
 */
function ConfirmAddress({ group, confirm, onView }: { group: GroupView; confirm: { address: string; link: string | null }; onView: (view: DomainMailView) => void }) {
  const [checking, setChecking] = useState(false);
  return (
    <div role="status" className="space-y-2 rounded-md border border-wait/40 bg-wait-soft px-3 py-3 text-[12.5px] leading-relaxed text-wait-ink">
      <p className="font-semibold">Confirm the Catervas address in Cloudflare</p>
      <p>
        Your aliases forward their mail to <span className="font-mono">{confirm.address}</span>. Cloudflare sent a confirmation link for it, and you must open it one time.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {confirm.link ? (
          <a href={confirm.link} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-[12.5px] font-medium text-primary-ink hover:bg-primary-hover">
            <ExternalLink size={14} aria-hidden /> Open the confirmation link
          </a>
        ) : (
          <span>The link arrives in a moment…</span>
        )}
        <Button
          dense
          aria-busy={checking}
          disabled={checking}
          onClick={() => {
            setChecking(true);
            void store.checkDomains(group.id).then((next) => {
              setChecking(false);
              if (next) onView(next);
            });
          }}
        >
          I opened the link
        </Button>
      </div>
    </div>
  );
}

const when = (at: number) => {
  const date = new Date(at);
  const today = new Date();
  return date.toDateString() === today.toDateString() ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : date.toLocaleDateString([], { day: "numeric", month: "short" });
};

const sizeWords = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** One alias's inbox: its emails on the left, the one opened on the right. */
export function AliasInbox({ group, view, aliasId, members, changes, onChoose }: { group: GroupView; view: DomainMailView; aliasId: string; members: AgentView[]; changes: number; onChoose: (choice: EmailChoice) => void }) {
  const domain = view.domains.find((each) => each.aliases.some((alias) => alias.id === aliasId))!;
  const alias = domain.aliases.find((each) => each.id === aliasId)!;
  const [list, setList] = useState<DomainEmailList | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<DomainEmailView | null>(null);
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    setOpenId(null);
    setMessage(null);
    setList(null);
    setTyped("");
    setSearch("");
  }, [aliasId]);

  // Read again whenever mail arrives or changes, which the stream says at once.
  useEffect(() => {
    let current = true;
    void store.loadAliasMail(group.id, aliasId, { search }).then((next) => {
      if (current && next) setList(next);
    });
    return () => {
      current = false;
    };
  }, [group.id, aliasId, search, changes]);

  useEffect(() => {
    if (openId === null) return;
    let current = true;
    void store.openDomainEmail(group.id, openId).then((next) => {
      if (current && next) setMessage(next);
    });
    return () => {
      current = false;
    };
  }, [group.id, openId]);

  const more = async () => {
    if (!list?.next) return;
    const next = await store.loadAliasMail(group.id, aliasId, { before: list.next, search });
    if (next) setList({ emails: [...list.emails, ...next.emails], next: next.next });
  };

  return (
    <section aria-label={alias.address} className="flex h-[calc(100vh-10rem)] min-h-[520px] flex-col">
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <h2 className="mr-1 font-display text-[18px] font-bold">{alias.address}</h2>
        <form
          role="search"
          className="ml-2 flex h-8 w-[300px] max-w-full items-center gap-2 rounded-md border border-line-mid px-2.5 focus-within:border-line-strong"
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(typed.trim());
          }}
        >
          <Search size={14} aria-hidden className="text-ink-3" />
          <input
            aria-label="Search this alias"
            placeholder="Search"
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
        <span className="ml-auto text-[12px] text-ink-3">Read by: {readersWords(alias.readers, members)}</span>
        <Button dense onClick={() => onChoose({ kind: "domain", id: domain.id })}>
          Alias settings
        </Button>
      </div>
      {!domain.live && (
        <p role="status" className="mb-3 rounded-md border border-line-mid bg-sunken px-3 py-2 text-[12.5px] text-ink-2">
          Catervas is not connected to its mail service now. New mail waits there and arrives here when Catervas connects again.
        </p>
      )}
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-line">
        <div className="flex w-[380px] min-w-[300px] shrink-0 flex-col border-r border-line">
          {list === null ? (
            <p className="p-4 text-[13px] text-ink-3">Reading…</p>
          ) : list.emails.length === 0 ? (
            <p className="p-4 text-[13px] text-ink-3">{search ? "No email matches." : `No email to ${alias.address} yet. Mail sent to it arrives here within seconds.`}</p>
          ) : (
            <ul aria-label="Emails" className="min-h-0 flex-1 overflow-y-auto">
              {list.emails.map((email) => (
                <li key={email.id} className="border-b border-line">
                  <button
                    type="button"
                    aria-current={openId === email.id ? "true" : undefined}
                    onClick={() => setOpenId(email.id)}
                    className={`relative block w-full py-2.5 pr-3 pl-6 text-left transition-colors ${openId === email.id ? "bg-active" : "hover:bg-hover"}`}
                  >
                    {email.unread && <span aria-label="Unread" className="absolute top-[17px] left-2.5 size-[7px] rounded-full bg-work" />}
                    <span className="flex items-center gap-2">
                      <span className={`min-w-0 flex-1 truncate text-[13px] ${email.unread ? "font-semibold" : ""}`}>{email.from.name ?? email.from.email ?? "Unknown sender"}</span>
                      {email.attachments > 0 && <Paperclip size={12} aria-label="Has attachments" className="shrink-0 text-ink-3" />}
                      <span className="shrink-0 text-[11.5px] text-ink-3">{when(email.receivedAt)}</span>
                    </span>
                    <span className={`mt-0.5 block truncate text-[13px] ${email.unread ? "font-semibold" : ""}`}>{email.subject || "(no subject)"}</span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-ink-3">{email.preview}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {list?.next && (
            <div className="border-t border-line p-2 text-center">
              <Button dense variant="quiet" onClick={() => void more()}>
                Show more
              </Button>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 overflow-y-auto">
          {message && message.id === openId ? (
            <article className="p-6">
              <h3 className="font-display text-[20px] font-bold">{message.subject || "(no subject)"}</h3>
              <div className="mt-3 space-y-0.5 text-[12.5px] text-ink-2">
                <p>
                  <span className="text-ink-3">From </span>
                  {message.from.name ? `${message.from.name} <${message.from.email ?? ""}>` : message.from.email}
                </p>
                <p>
                  <span className="text-ink-3">To </span>
                  {message.to.map((each) => each.email).join(", ") || alias.address}
                </p>
                {message.cc.length > 0 && (
                  <p>
                    <span className="text-ink-3">Cc </span>
                    {message.cc.map((each) => each.email).join(", ")}
                  </p>
                )}
                <p className="text-ink-3">{new Date(message.receivedAt).toLocaleString()}</p>
              </div>
              <div className="mt-3 flex gap-2">
                <Button
                  dense
                  icon={<Mail size={14} aria-hidden />}
                  onClick={() => void store.markDomainEmail(group.id, message.id, true).then(() => (setOpenId(null), setMessage(null)))}
                >
                  Mark unread
                </Button>
                <ConfirmButton
                  dense
                  confirmLabel="Delete this email"
                  question="It is deleted from Catervas. Agents can no longer read it."
                  onConfirm={() => void store.deleteDomainEmail(group.id, message.id).then(() => (setOpenId(null), setMessage(null)))}
                >
                  <Trash2 size={14} aria-hidden /> Delete
                </ConfirmButton>
              </div>
              <pre className="mt-5 font-sans text-[13.5px] leading-relaxed whitespace-pre-wrap text-ink">{message.text || "(This email has no text.)"}</pre>
              {message.attachmentList.length > 0 && (
                <div className="mt-5 border-t border-line pt-3">
                  <p className="mb-1.5 text-[12px] text-ink-3">Attachments</p>
                  <ul className="space-y-1">
                    {message.attachmentList.map((each, index) => (
                      <li key={index} className="flex items-center gap-2 text-[12.5px] text-ink-2">
                        <Paperclip size={12} aria-hidden className="text-ink-3" /> {each.name} <span className="text-ink-3">({sizeWords(each.size)})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          ) : (
            <p className="p-8 text-center text-[13px] text-ink-3">{openId ? "Reading…" : "Choose an email to read it."}</p>
          )}
        </div>
      </div>
    </section>
  );
}
