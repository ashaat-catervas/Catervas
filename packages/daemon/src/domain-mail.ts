import { randomBytes, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type WebSocket from "ws";
import { CLOUDFLARE_MAIL_HOST, CLOUDFLARE_SCOPES, CloudflareApi, cloudflareSender, type CloudflareSend, type CloudflareZone } from "./cloudflare-api.js";
import { CatervasError } from "./errors.js";
import { parseMail, type ParsedMail } from "./mail-parse.js";
import { RECEIVER_VERSION, receiverScriptName, receiverUpload } from "./mail-receiver.js";
import type { ConnectorSignIn } from "./oauth.js";
import type { Store } from "./store.js";
import type { DomainEmailRow, MailAliasRow, MailDomainRow, MailReceiverRow } from "./store-workspace.js";
import type { Secrets } from "./vault.js";

/*
 * Email with a workspace's own domains (owner, 5 December 2026). An Owner signs the workspace in to their own
 * Cloudflare account, where the DNS of the domain already is, through Catervas's sign-in relay. Catervas then:
 *
 * 1. places a receiving program (mail-receiver.ts) in that account, one for each workspace, with a secret only this
 *    workspace holds;
 * 2. switches on Cloudflare's email service (Email Routing) for each domain the Owner adds, which writes the
 *    domain's mail records itself; and
 * 3. makes one Email Routing rule for each alias, which hands the alias's mail to the receiving program.
 *
 * Catervas keeps a WebSocket open to each receiving program's mailbox. The mailbox tells it the moment an email
 * arrives; Catervas fetches the email, keeps it in the workspace's database, and deletes it from the mailbox. While
 * Catervas is offline the mailbox keeps the email, and Catervas collects it when it connects again. So the mail
 * never passes through a server of Catervas, and arrives within seconds.
 *
 * The Cloudflare sign-in belongs to the workspace, as the Outlook mailbox's does: it is kept under the connector name
 * "email-cloudflare" with the workspace's id as its holder, which no agent has. Only an Owner reaches it (access.ts),
 * and no agent tool ever uses it, because it can place programs in the person's account. Mail keeps arriving when
 * the sign-in ends, because the receiving program needs only its own secret; only adding or changing domains and
 * aliases needs the sign-in.
 *
 * Agents read the mail of the aliases an Owner lets them read, through the workspace connection (email-mcp.ts).
 *
 * Catervas Cloud has no part that runs all the time, so it keeps no connection open. There the receiving program sends
 * a notice of each new email to an address of the cloud instead (`push`, owner, 6 December 2026), and the cloud
 * collects the email then. It also collects what waits when a domain is added and, at most once a minute, when the
 * Email place is opened, in case a notice did not arrive.
 */

/** The connector name the workspace's Cloudflare sign-in is kept under. */
export const CLOUDFLARE_CONNECTOR = "email-cloudflare";

/** Cloudflare allows 200 Email Routing rules on each domain, and Catervas makes one for each alias. */
export const MOST_ALIASES = 200;

const PAGE = 50;
/** How often Catervas says it is still there, so that a connection that died unnoticed is found. */
const PING_MS = 30_000;
const FIRST_RETRY_MS = 2_000;
const LONGEST_RETRY_MS = 5 * 60_000;
const HOSTNAME = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const LOCAL_PART = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/;

export interface DomainAliasView {
  id: string;
  address: string;
  /** The agents that may read this alias's mail; null for every agent of the workspace. */
  readers: string[] | null;
  total: number;
  unread: number;
}

export interface MailDomainView {
  id: string;
  name: string;
  status: MailDomainRow["status"];
  note: string | null;
  accountName: string;
  /** True while Catervas is connected to the mailbox in this domain's Cloudflare account. */
  live: boolean;
  aliases: DomainAliasView[];
}

export interface DomainMailView {
  groupId: string;
  /** Whether this copy of Catervas can sign in to Cloudflare: catervas.com offers Catervas's Cloudflare app. */
  offered: boolean;
  signedIn: boolean;
  /** True when the sign-in stopped being accepted by itself, so that an Owner has to sign in again. */
  ended: boolean;
  domains: MailDomainView[];
}

export interface DomainEmailSummary {
  id: string;
  address: string;
  from: { name: string | null; email: string | null };
  subject: string;
  receivedAt: number;
  preview: string;
  unread: boolean;
  attachments: number;
}

export interface DomainEmailView extends DomainEmailSummary {
  to: Array<{ name: string | null; email: string }>;
  cc: Array<{ name: string | null; email: string }>;
  sentAt: number | null;
  text: string;
  attachmentList: Array<{ name: string; type: string; size: number }>;
}

export interface DomainEmailList {
  emails: DomainEmailSummary[];
  /** Pass as `before` for the next page; null when this was the last. */
  next: number | null;
}

/** One live connection to a receiving program's mailbox. */
interface Link {
  receiver: MailReceiverRow;
  socket: WebSocket | null;
  live: boolean;
  retryMs: number;
  retry: NodeJS.Timeout | null;
  ping: NodeJS.Timeout | null;
  collecting: Promise<void> | null;
  again: boolean;
  closed: boolean;
}

export interface DomainMailOptions {
  signIn: ConnectorSignIn;
  vault: Secrets;
  store: Store;
  /** Whether catervas.com offers Catervas's Cloudflare app now. */
  offered: () => Promise<boolean>;
  /** How Catervas reaches Cloudflare's API with the workspace's sign-in; tests give a stand-in. */
  cloudflare?: (groupId: string) => CloudflareSend;
  /** How Catervas reaches a receiving program over HTTP; tests give a stand-in. */
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  /**
   * How Catervas opens a WebSocket to a receiving program. The daemon gives the `ws` one, and tests a stand-in. Left
   * out, as in the cloud, no connection is opened.
   */
  socket?: (url: string, key: string) => WebSocket;
  /**
   * The address of this Catervas where a receiving program sends a notice of each new email, for one workspace and
   * Cloudflare account. Given where Catervas keeps no connection open (the cloud); then `socket` is not used.
   */
  push?: (groupId: string, accountId: string) => string;
  /** Keep the host running until work started in the background has ended (the cloud's objects). */
  keepAlive?: (work: Promise<unknown>) => void;
  /**
   * The most bytes one kept email's row may hold. A cloud object's database takes rows of 2 MB at most, so there a
   * larger email is kept without its raw form, and its text is cut. Left out, as on a computer, every email is whole.
   */
  mostRowBytes?: number;
  now?: () => number;
}

/** In push mode, how long after one look at the waiting mail the Email place's opening looks again. */
const LOOK_AGAIN_MS = 60_000;

/**
 * "changed" for anything the Email place shows, and "arrived" only when new mail was kept, which wakes the jobs that
 * watch an address (email-jobs.ts).
 */
export class DomainMail extends EventEmitter<{ changed: [groupId: string]; arrived: [groupId: string] }> {
  private readonly links = new Map<string, Link>();
  /** In push mode, when each receiving program's mailbox was last looked at, by `linkKey`. */
  private readonly looked = new Map<string, number>();
  private readonly fetch: (input: string, init?: RequestInit) => Promise<Response>;
  private readonly now: () => number;
  private stopped = false;

  constructor(private readonly options: DomainMailOptions) {
    super();
    this.fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.now = options.now ?? Date.now;
  }

  /** True when this connector name is a workspace's Cloudflare sign-in for its email domains. */
  static isConnector(connector: string): boolean {
    return connector === CLOUDFLARE_CONNECTOR;
  }

  /** Connect to every receiving program Catervas placed, as Catervas starts. */
  start(): void {
    for (const receiver of this.options.store.allMailReceivers()) this.connect(receiver);
  }

  /** Close every connection, as Catervas stops. */
  stop(): void {
    this.stopped = true;
    for (const link of this.links.values()) this.close(link);
    this.links.clear();
  }

  /* ---------- The view ---------- */

  async view(groupId: string): Promise<DomainMailView> {
    if (this.options.push) this.lookSoon(groupId);
    const signedIn = this.options.signIn.isSignedIn(groupId, CLOUDFLARE_CONNECTOR);
    const receivers = new Map(this.options.store.mailReceivers(groupId).map((receiver) => [receiver.accountId, receiver]));
    const counts = new Map(this.options.store.domainEmailCounts(groupId).map((each) => [each.address, each]));
    const aliases = this.options.store.mailAliases(groupId);
    return {
      groupId,
      offered: await this.options.offered().catch(() => false),
      signedIn,
      ended: !signedIn && this.options.signIn.hasLapsed(groupId, CLOUDFLARE_CONNECTOR),
      domains: this.options.store.mailDomains(groupId).map((domain) => ({
        id: domain.id,
        name: domain.name,
        status: domain.status,
        note: domain.note,
        accountName: receivers.get(domain.accountId)?.accountName ?? domain.accountId,
        // In push mode there is no connection: the receiving program reaches Catervas with each notice.
        live: this.options.push ? receivers.has(domain.accountId) : this.links.get(linkKey(groupId, domain.accountId))?.live === true,
        aliases: aliases
          .filter((alias) => alias.domainId === domain.id)
          .map((alias) => ({
            id: alias.id,
            address: alias.address,
            readers: alias.readers,
            total: counts.get(alias.address)?.total ?? 0,
            unread: counts.get(alias.address)?.unread ?? 0,
          })),
      })),
    };
  }

  /* ---------- The Cloudflare sign-in ---------- */

  /** Start the workspace's Cloudflare sign-in. Answers with the page to open. */
  async begin(groupId: string): Promise<string> {
    if (!(await this.options.offered().catch(() => false))) {
      throw new CatervasError(503, "Cloudflare sign-in is not ready on catervas.com yet.");
    }
    return this.options.signIn.begin(groupId, CLOUDFLARE_CONNECTOR, { url: "https://api.cloudflare.com/", cloudflare: { scopes: [...CLOUDFLARE_SCOPES] } });
  }

  /** The sign-in finished. */
  completed(groupId: string): void {
    this.emit("changed", groupId);
  }

  /** Forget the Cloudflare sign-in. Mail keeps arriving; domains and aliases cannot change until an Owner signs in again. */
  async signOut(groupId: string): Promise<DomainMailView> {
    await this.options.signIn.signOut(groupId, CLOUDFLARE_CONNECTOR);
    this.emit("changed", groupId);
    return this.view(groupId);
  }

  /** The domains of the signed-in Cloudflare account, for the person to choose from. */
  async zones(groupId: string): Promise<CloudflareZone[]> {
    return this.api(groupId).zones();
  }

  /* ---------- Domains ---------- */

  /**
   * Add a domain, or a subdomain of a domain in the signed-in account. A name that already receives mail elsewhere is
   * refused, because Cloudflare's email service would replace its mail records and that mail would stop.
   */
  async addDomain(groupId: string, given: string): Promise<DomainMailView> {
    const name = given.trim().toLowerCase().replace(/\.$/, "");
    if (!HOSTNAME.test(name)) throw new CatervasError(400, "Type a domain name, such as acme.com or agents.acme.com.");
    if (this.options.store.mailDomains(groupId).some((domain) => domain.name === name)) {
      throw new CatervasError(409, `${name} is already one of this workspace's domains.`);
    }
    const api = this.api(groupId);
    const zone = (await api.zones())
      .filter((each) => name === each.name || name.endsWith(`.${each.name}`))
      .sort((a, b) => b.name.length - a.name.length)[0];
    if (!zone) {
      throw new CatervasError(404, `${name} is not in the Cloudflare account you signed in to. Add it to that account first, or sign in to the account that holds it.`);
    }
    const elsewhere = (await step("read the mail records of the domain", api.mailRecords(zone.id, name))).filter((record) => !CLOUDFLARE_MAIL_HOST.test(record.content));
    if (elsewhere.length > 0) {
      const hosts = [...new Set(elsewhere.map((record) => record.content))].slice(0, 3).join(", ");
      throw new CatervasError(
        409,
        `${name} already receives mail through ${hosts}. Cloudflare's email service would replace those records, and that mail would stop. ` +
          `Use a subdomain instead, such as agents.${name}.`,
      );
    }
    const receiver = await this.ensureReceiver(groupId, api, zone);
    await step("switch on Cloudflare's email service for the domain", api.enableRouting(zone.id, name));
    const domain: MailDomainRow = {
      id: `mdom_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
      groupId,
      accountId: receiver.accountId,
      zoneId: zone.id,
      name,
      status: "setting-up",
      note: null,
      createdAt: this.now(),
    };
    this.options.store.addMailDomain(domain);
    await this.checkDomain(api, domain);
    this.emit("changed", groupId);
    return this.view(groupId);
  }

  /** Look again at the mail records of the domains still setting up, and say which are ready. */
  async check(groupId: string): Promise<DomainMailView> {
    const waiting = this.options.store.mailDomains(groupId).filter((domain) => domain.status !== "ready");
    if (waiting.length > 0) {
      const api = this.api(groupId);
      for (const domain of waiting) await this.checkDomain(api, domain);
      this.emit("changed", groupId);
    }
    return this.view(groupId);
  }

  private async checkDomain(api: CloudflareApi, domain: MailDomainRow): Promise<void> {
    try {
      const records = await api.mailRecords(domain.zoneId, domain.name);
      const ready = records.length > 0 && records.every((record) => CLOUDFLARE_MAIL_HOST.test(record.content));
      this.options.store.setMailDomainStatus(domain.id, ready ? "ready" : "setting-up", null);
    } catch (error) {
      this.options.store.setMailDomainStatus(domain.id, "problem", (error as Error).message.slice(0, 300));
    }
  }

  /**
   * Remove a domain: the rules Catervas made for its aliases, and the mail kept of them. Cloudflare's email service
   * stays on for the domain, as switching it off could change records the person relies on. When no domain of the
   * workspace uses the account any more, Catervas deletes the receiving program ("Workers Admin"). A sign-in made before
   * 8 December 2026 has only "Workers Editor", which may not delete it: then the program stays, idle, and Catervas
   * keeps it to use again when a domain of that account is added; the person can delete it in Cloudflare.
   */
  async removeDomain(groupId: string, domainId: string): Promise<DomainMailView> {
    const domain = this.domainOf(groupId, domainId);
    const api = this.api(groupId);
    for (const alias of this.options.store.mailAliases(groupId).filter((each) => each.domainId === domain.id)) {
      await api.removeRule(domain.zoneId, alias.ruleId);
      this.options.store.deleteMailAlias(alias.id);
      this.options.store.deleteDomainEmailsOf(groupId, alias.address);
    }
    this.options.store.deleteMailDomain(domain.id);
    if (!this.options.store.mailDomains(groupId).some((each) => each.accountId === domain.accountId)) {
      const receiver = this.options.store.mailReceivers(groupId).find((each) => each.accountId === domain.accountId);
      if (receiver) {
        if (await api.removeScript(receiver.accountId, receiver.script)) {
          this.disconnect(groupId, receiver.accountId);
          this.options.store.deleteMailReceiver(groupId, receiver.accountId);
          this.options.vault.removePrefix(keyKey(groupId, receiver.accountId));
        }
      }
    }
    this.emit("changed", groupId);
    return this.view(groupId);
  }

  /* ---------- Aliases ---------- */

  async addAlias(groupId: string, domainId: string, given: { name: string; readers: string[] | null }): Promise<DomainMailView> {
    const domain = this.domainOf(groupId, domainId);
    const local = given.name.trim().toLowerCase();
    if (!LOCAL_PART.test(local)) {
      throw new CatervasError(400, "Use letters, digits, dots, dashes or plus signs for the alias, such as support or billing.");
    }
    const address = `${local}@${domain.name}`;
    const aliases = this.options.store.mailAliases(groupId);
    if (aliases.some((alias) => alias.address === address)) throw new CatervasError(409, `${address} is already an alias.`);
    if (aliases.filter((alias) => alias.domainId === domain.id).length >= MOST_ALIASES) {
      throw new CatervasError(409, `A domain can have at most ${MOST_ALIASES} aliases, which is Cloudflare's limit of rules for each domain.`);
    }
    const receiver = this.options.store.mailReceivers(groupId).find((each) => each.accountId === domain.accountId);
    if (!receiver) throw new CatervasError(409, "The receiving program of this domain is missing. Remove the domain and add it again.");
    const api = this.api(groupId);
    // An address the person already routes in Cloudflare, such as to their own mailbox, is never taken over.
    if ((await api.ruleAddresses(domain.zoneId)).some((rule) => rule.address === address)) {
      throw new CatervasError(409, `${address} already has a rule in Cloudflare that Catervas did not make. Catervas leaves it as it is. Remove that rule in Cloudflare first, or choose another name.`);
    }
    const ruleId = await api.addRule(domain.zoneId, address, receiver.script);
    const row: MailAliasRow = {
      id: `mali_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
      groupId,
      domainId: domain.id,
      address,
      ruleId,
      readers: given.readers === null ? null : [...new Set(given.readers)],
      createdAt: this.now(),
    };
    this.options.store.addMailAlias(row);
    this.emit("changed", groupId);
    return this.view(groupId);
  }

  /** Change which agents may read an alias's mail. Needs no Cloudflare sign-in. */
  setReaders(groupId: string, aliasId: string, readers: string[] | null): Promise<DomainMailView> {
    this.aliasOf(groupId, aliasId);
    this.options.store.setMailAliasReaders(aliasId, readers === null ? null : [...new Set(readers)]);
    this.emit("changed", groupId);
    return this.view(groupId);
  }

  /** Remove an alias: its Cloudflare rule, so that its mail is refused from now on, and the mail kept of it. */
  async removeAlias(groupId: string, aliasId: string): Promise<DomainMailView> {
    const alias = this.aliasOf(groupId, aliasId);
    const domain = this.domainOf(groupId, alias.domainId);
    await this.api(groupId).removeRule(domain.zoneId, alias.ruleId);
    this.options.store.deleteMailAlias(alias.id);
    this.options.store.deleteDomainEmailsOf(groupId, alias.address);
    this.emit("changed", groupId);
    return this.view(groupId);
  }

  /** An agent was removed: it reads no alias any more. */
  forgetAgent(groupId: string, agentId: string): void {
    for (const alias of this.options.store.mailAliases(groupId)) {
      if (alias.readers?.includes(agentId)) this.options.store.setMailAliasReaders(alias.id, alias.readers.filter((each) => each !== agentId));
    }
  }

  /** A workspace was deleted: close its connections. Its rows go with it. */
  forget(groupId: string): void {
    for (const [key, link] of [...this.links.entries()]) {
      if (link.receiver.groupId !== groupId) continue;
      this.close(link);
      this.links.delete(key);
    }
  }

  /* ---------- Reading mail ---------- */

  /** The emails of one alias, or of every alias with "all", newest first. */
  list(groupId: string, alias: string, options: { before?: number; search?: string } = {}): DomainEmailList {
    const addresses = alias === "all" ? this.options.store.mailAliases(groupId).map((each) => each.address) : [this.aliasOf(groupId, alias).address];
    return this.page(groupId, addresses, options);
  }

  /** One email, whole. Reading it on the Email place marks it read. */
  message(groupId: string, id: string): DomainEmailView {
    const row = this.options.store.domainEmail(groupId, id);
    if (!row) throw new CatervasError(404, "This email is not here any more.");
    if (row.unread) {
      this.options.store.markDomainEmail(groupId, id, false);
      this.emit("changed", groupId);
    }
    return whole({ ...row, unread: false });
  }

  mark(groupId: string, id: string, unread: boolean): void {
    if (!this.options.store.domainEmail(groupId, id)) throw new CatervasError(404, "This email is not here any more.");
    this.options.store.markDomainEmail(groupId, id, unread);
    this.emit("changed", groupId);
  }

  delete(groupId: string, id: string): void {
    this.options.store.deleteDomainEmail(groupId, id);
    this.emit("changed", groupId);
  }

  /* ---------- What agents read ---------- */

  /** The aliases an agent may read. */
  agentAliases(groupId: string, agentId: string): string[] {
    return this.options.store
      .mailAliases(groupId)
      .filter((alias) => alias.readers === null || alias.readers.includes(agentId))
      .map((alias) => alias.address);
  }

  agentList(groupId: string, agentId: string, address: string | null, options: { before?: number; search?: string } = {}): DomainEmailList {
    const allowed = this.agentAliases(groupId, agentId);
    if (allowed.length === 0) throw new CatervasError(403, "No alias of this workspace's own domains is open to you. An Owner chooses which agents read each alias, on the Email place.");
    const wanted = address === null ? allowed : [address.trim().toLowerCase()];
    if (wanted.some((each) => !allowed.includes(each))) {
      throw new CatervasError(403, `You may read only these aliases: ${allowed.join(", ")}.`);
    }
    return this.page(groupId, wanted, options);
  }

  /** One email for an agent. An agent's reading does not mark it read for the person. */
  agentRead(groupId: string, agentId: string, id: string): DomainEmailView {
    const row = this.options.store.domainEmail(groupId, id);
    if (!row || !this.agentAliases(groupId, agentId).includes(row.address)) throw new CatervasError(404, "No email with this id is open to you.");
    return whole(row);
  }

  private page(groupId: string, addresses: string[], options: { before?: number; search?: string }): DomainEmailList {
    const rows = this.options.store.domainEmails(groupId, addresses, { limit: PAGE + 1, before: options.before, search: options.search });
    const more = rows.length > PAGE;
    const shown = rows.slice(0, PAGE);
    return { emails: shown.map(summary), next: more ? shown[shown.length - 1]!.receivedAt : null };
  }

  /* ---------- The receiving program ---------- */

  private async ensureReceiver(groupId: string, api: CloudflareApi, zone: CloudflareZone): Promise<MailReceiverRow> {
    const kept = this.options.store.mailReceivers(groupId).find((each) => each.accountId === zone.accountId);
    if (kept && kept.version === RECEIVER_VERSION) return kept;
    const script = receiverScriptName(groupId);
    // A Worker of the same name that Catervas did not place is never written over.
    if (!kept && (await step("look for the receiving program", api.hasScript(zone.accountId, script), true))) {
      throw new CatervasError(
        409,
        `The Cloudflare account already has a Worker named ${script}, which this workspace did not place. Catervas does not write over it. Remove it in Cloudflare, or sign in to another account.`,
      );
    }
    const subdomain = await step("read the account's workers.dev address", api.workersSubdomain(zone.accountId), true);
    if (!subdomain) {
      throw new CatervasError(
        409,
        "This Cloudflare account has no workers.dev address yet. Open Workers & Pages in Cloudflare once and choose a name for it, then add the domain again.",
      );
    }
    let key = this.options.vault.get(keyKey(groupId, zone.accountId));
    if (!key) {
      key = randomBytes(32).toString("base64url");
      this.options.vault.set(keyKey(groupId, zone.accountId), key);
    }
    await step(
      "place the receiving program in the account",
      api.uploadScript(zone.accountId, script, receiverUpload(key, !kept, this.options.push?.(groupId, zone.accountId) ?? null)),
      true,
    );
    await step("put the receiving program on workers.dev", api.showScript(zone.accountId, script), true);
    const receiver: MailReceiverRow = {
      groupId,
      accountId: zone.accountId,
      accountName: zone.accountName,
      script,
      url: `https://${script}.${subdomain}.workers.dev`,
      version: RECEIVER_VERSION,
      createdAt: kept?.createdAt ?? this.now(),
    };
    this.options.store.saveMailReceiver(receiver);
    this.disconnect(groupId, zone.accountId);
    this.connect(receiver);
    return receiver;
  }

  private connect(receiver: MailReceiverRow): void {
    if (this.stopped) return;
    const key = linkKey(receiver.groupId, receiver.accountId);
    const link: Link = { receiver, socket: null, live: false, retryMs: FIRST_RETRY_MS, retry: null, ping: null, collecting: null, again: false, closed: false };
    this.links.set(key, link);
    this.open(link);
  }

  private open(link: Link): void {
    if (link.closed || this.stopped) return;
    // In push mode no connection is kept: what waits is collected once, and each notice brings the rest.
    if (this.options.push) {
      this.background(this.collect(link));
      return;
    }
    if (!this.options.socket) return;
    const secret = this.options.vault.get(keyKey(link.receiver.groupId, link.receiver.accountId));
    if (!secret) return;
    const url = `${link.receiver.url.replace(/^http/, "ws")}/socket`;
    let socket: WebSocket;
    try {
      socket = this.options.socket(url, secret);
    } catch {
      this.again(link);
      return;
    }
    link.socket = socket;
    socket.on("open", () => {
      link.live = true;
      link.retryMs = FIRST_RETRY_MS;
      link.ping = setInterval(() => {
        try {
          socket.send("ping");
        } catch {
          // The close that follows tries again.
        }
      }, PING_MS);
      link.ping.unref?.();
      this.emit("changed", link.receiver.groupId);
      // What arrived while Catervas was away.
      void this.collect(link);
    });
    socket.on("message", (data) => {
      const text = data.toString();
      if (text === "pong") return;
      try {
        if ((JSON.parse(text) as { type?: string }).type === "new") void this.collect(link);
      } catch {
        // Not a notice.
      }
    });
    socket.on("error", () => {
      // The close that follows tries again.
    });
    socket.on("close", () => {
      const was = link.live;
      link.live = false;
      link.socket = null;
      if (link.ping) clearInterval(link.ping);
      link.ping = null;
      if (was) this.emit("changed", link.receiver.groupId);
      this.again(link);
    });
  }

  private again(link: Link): void {
    if (link.closed || this.stopped || link.retry) return;
    link.retry = setTimeout(() => {
      link.retry = null;
      this.open(link);
    }, link.retryMs);
    link.retry.unref?.();
    link.retryMs = Math.min(link.retryMs * 2, LONGEST_RETRY_MS);
  }

  private disconnect(groupId: string, accountId: string): void {
    const key = linkKey(groupId, accountId);
    const link = this.links.get(key);
    if (!link) return;
    this.close(link);
    this.links.delete(key);
  }

  private close(link: Link): void {
    link.closed = true;
    if (link.retry) clearTimeout(link.retry);
    if (link.ping) clearInterval(link.ping);
    try {
      link.socket?.close();
    } catch {
      // Already closed.
    }
  }

  /** Fetch what waits in a mailbox. A notice that comes while fetching makes it look once more after. */
  private collect(link: Link): Promise<void> {
    if (link.collecting) {
      link.again = true;
      return link.collecting;
    }
    link.collecting = (async () => {
      do {
        link.again = false;
        await this.collectOnce(link).catch(() => {
          // Tried again at the next notice or the next connection.
        });
      } while (link.again && !link.closed);
    })().finally(() => {
      link.collecting = null;
    });
    return link.collecting;
  }

  /** Collect every waiting email now. Answers how many were new. Used by the tests and after each notice. */
  async collectNow(groupId: string): Promise<void> {
    for (const link of this.links.values()) if (link.receiver.groupId === groupId) await this.collect(link);
  }

  /**
   * A receiving program's notice of a new email, sent to this Catervas's push address with the program's secret. The
   * secret is compared in constant time; a wrong one is refused. Then the mailbox is collected.
   */
  async pushed(groupId: string, accountId: string, authorization: string | null): Promise<boolean> {
    const receiver = this.options.store.mailReceivers(groupId).find((each) => each.accountId === accountId);
    const secret = receiver ? this.options.vault.get(keyKey(groupId, accountId)) : undefined;
    if (!receiver || !secret || !sameText(authorization ?? "", `Bearer ${secret}`)) return false;
    await this.collect(this.linkFor(receiver));
    return true;
  }

  /** In push mode, look at what waits for each receiving program of the workspace, at most once a minute. */
  private lookSoon(groupId: string): void {
    const now = this.now();
    for (const receiver of this.options.store.mailReceivers(groupId)) {
      const key = linkKey(groupId, receiver.accountId);
      if (now - (this.looked.get(key) ?? 0) < LOOK_AGAIN_MS) continue;
      this.looked.set(key, now);
      this.background(this.collect(this.linkFor(receiver)));
    }
  }

  /** The link of a receiving program, made without a connection where none is kept yet (push mode). */
  private linkFor(receiver: MailReceiverRow): Link {
    const key = linkKey(receiver.groupId, receiver.accountId);
    const found = this.links.get(key);
    if (found) return found;
    const link: Link = { receiver, socket: null, live: false, retryMs: FIRST_RETRY_MS, retry: null, ping: null, collecting: null, again: false, closed: false };
    this.links.set(key, link);
    return link;
  }

  private background(work: Promise<unknown>): void {
    if (this.options.keepAlive) this.options.keepAlive(work);
    else void work;
  }

  private async collectOnce(link: Link): Promise<void> {
    const { groupId, accountId, url } = link.receiver;
    const secret = this.options.vault.get(keyKey(groupId, accountId));
    if (!secret) return;
    const headers = { authorization: `Bearer ${secret}` };
    const listed = await this.fetch(`${url}/mail`, { headers, signal: AbortSignal.timeout(30_000) });
    if (!listed.ok) return;
    const waiting = (await listed.json()) as Array<{ id?: unknown; to?: unknown; at?: unknown }>;
    let kept = false;
    for (const entry of Array.isArray(waiting) ? waiting : []) {
      if (typeof entry.id !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(entry.id)) continue;
      const answer = await this.fetch(`${url}/mail/${entry.id}`, { headers, signal: AbortSignal.timeout(60_000) });
      if (!answer.ok) continue;
      const raw = new Uint8Array(await answer.arrayBuffer());
      const address = (answer.headers.get("x-to") ?? (typeof entry.to === "string" ? entry.to : "")).toLowerCase();
      const at = Number(answer.headers.get("x-at") ?? entry.at);
      const parsed = readSafely(raw);
      const most = this.options.mostRowBytes;
      // Where rows are small, the raw form of a large email is left out (nothing reads it back yet), and the text is
      // cut to a size that fits even when every character takes three bytes.
      const keptRaw = most !== undefined && raw.byteLength > most / 2 ? new Uint8Array(0) : raw;
      const room = most === undefined ? Infinity : Math.floor((most - keptRaw.byteLength) / 4);
      const text = parsed.text.length > room ? `${parsed.text.slice(0, room)}\n\n(Catervas kept only the start of this long email.)` : parsed.text;
      this.options.store.addDomainEmail({
        id: `dmail_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
        groupId,
        remoteId: entry.id,
        address,
        messageId: parsed.messageId,
        fromName: parsed.from?.name ?? null,
        fromEmail: parsed.from?.email ?? (answer.headers.get("x-from") || null),
        recipients: { to: parsed.to, cc: parsed.cc },
        subject: parsed.subject,
        sentAt: parsed.date,
        receivedAt: Number.isFinite(at) && at > 0 ? at : this.now(),
        text,
        attachments: parsed.attachments,
        unread: true,
        raw: keptRaw,
      });
      kept = true;
      // Deleted from the mailbox only once it is kept here; one kept twice is kept once, by its id.
      await this.fetch(`${url}/mail/${entry.id}`, { method: "DELETE", headers, signal: AbortSignal.timeout(30_000) }).catch(() => null);
    }
    if (kept) {
      this.emit("changed", groupId);
      this.emit("arrived", groupId);
    }
  }

  /* ---------- Helpers ---------- */

  private api(groupId: string): CloudflareApi {
    if (!this.options.signIn.isSignedIn(groupId, CLOUDFLARE_CONNECTOR)) {
      throw new CatervasError(409, "Sign in to Cloudflare first, on the Email place.");
    }
    const send =
      this.options.cloudflare?.(groupId) ??
      cloudflareSender(async (forceRenew) => {
        const token = await this.options.signIn.accessToken(groupId, CLOUDFLARE_CONNECTOR, forceRenew);
        if (!token) {
          this.emit("changed", groupId);
          throw new CatervasError(401, "Cloudflare no longer accepts this workspace's sign-in. Sign in to Cloudflare again, on the Email place.");
        }
        return token;
      }, this.fetch);
    return new CloudflareApi(send);
  }

  // Not named "domain": Cloudflare's EventEmitter has a property of that name, which would hide the method.
  private domainOf(groupId: string, domainId: string): MailDomainRow {
    const domain = this.options.store.mailDomains(groupId).find((each) => each.id === domainId);
    if (!domain) throw new CatervasError(404, "This domain is not in this workspace.");
    return domain;
  }

  private aliasOf(groupId: string, aliasId: string): MailAliasRow {
    const alias = this.options.store.mailAliases(groupId).find((each) => each.id === aliasId);
    if (!alias) throw new CatervasError(404, "This alias is not in this workspace.");
    return alias;
  }
}

/** The most of an email that is read for its text; the raw email is kept whole. */
const MOST_READ = 8 * 1024 * 1024;

/**
 * Read an email without ever stopping the mailbox: an email Catervas cannot read is kept with a note, so that it is
 * deleted from the mailbox and the emails behind it arrive. A stranger can send anything.
 */
function readSafely(raw: Uint8Array): ParsedMail {
  try {
    return parseMail(raw.byteLength > MOST_READ ? raw.subarray(0, MOST_READ) : raw);
  } catch {
    return { messageId: null, from: null, to: [], cc: [], replyTo: null, subject: "(Catervas could not read this email)", date: null, text: "Catervas could not read this email. Its raw form is kept.", attachments: [] };
  }
}

/**
 * Name the step of adding a domain in Cloudflare's refusal, so that the person, and whoever looks into it, knows which
 * call Cloudflare refused. Without it, the owner's first try in production (8 December 2026) said only "Cloudflare
 * refused: No access to the specified resource." and read as a refusal of the subdomain. A refusal of permission while
 * placing the receiving program usually means a sign-in from before that day, which has "Workers Editor" and not
 * "Workers Admin": the person is told to sign in again.
 */
async function step<T>(what: string, call: Promise<T>, receiverStep = false): Promise<T> {
  try {
    return await call;
  } catch (error) {
    const cloudflareStatus = (error as { cloudflareStatus?: number }).cloudflareStatus;
    if (cloudflareStatus === undefined || !(error instanceof Error)) throw error;
    const said = error.message.replace(/^Cloudflare refused: /, "");
    const again =
      receiverStep && (cloudflareStatus === 401 || cloudflareStatus === 403)
        ? ' Sign out of Cloudflare and sign in again, so that Catervas gets the permission "Workers Admin", which it needs to place this program.'
        : "";
    const status = (error as { status?: number }).status ?? 502;
    throw Object.assign(new CatervasError(status, `Cloudflare refused when Catervas tried to ${what}: ${said}${again}`), { cloudflareStatus });
  }
}

/** Whether two texts are the same, compared in a time that does not depend on where they differ. */
function sameText(given: string, wanted: string): boolean {
  if (given.length !== wanted.length) return false;
  let differ = 0;
  for (let i = 0; i < given.length; i++) differ |= given.charCodeAt(i) ^ wanted.charCodeAt(i);
  return differ === 0;
}

const linkKey = (groupId: string, accountId: string) => `${groupId}|${accountId}`;
const keyKey = (groupId: string, accountId: string) => `group/${groupId}/mail-receiver/${accountId}/key`;

function summary(row: DomainEmailRow): DomainEmailSummary {
  return {
    id: row.id,
    address: row.address,
    from: { name: row.fromName, email: row.fromEmail },
    subject: row.subject,
    receivedAt: row.receivedAt,
    preview: row.text.replace(/\s+/g, " ").trim().slice(0, 160),
    unread: row.unread,
    attachments: row.attachments.length,
  };
}

function whole(row: DomainEmailRow): DomainEmailView {
  return {
    ...summary(row),
    to: row.recipients.to,
    cc: row.recipients.cc,
    sentAt: row.sentAt,
    text: row.text,
    attachmentList: row.attachments,
  };
}
