import { randomBytes } from "node:crypto";
import type { Nodes, PhrasingContent, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { z } from "zod";
import { CatervasError } from "./errors.js";
import type { Store } from "./store.js";
import type { Secrets } from "./vault.js";
import { memoryStates, type PendingStates, type VisibilitySignInHost } from "./visibility-host.js";

/**
 * Visibility's Publish to WordPress (Phase 3, part 4). Each person who publishes connects their own WordPress account,
 * through WordPress's own page that approves an application (WordPress 5.6 and later), which hands back an application
 * password. Visibility keeps it in the vault for that person in that workspace only, and Publish sends the post with
 * it, so WordPress names that person as the author (owner, 5 December 2026).
 *
 * WordPress accepts a plain http:// return address only for 127.0.0.1 and [::1] (wp_is_authorize_application_redirect_url_valid),
 * so the return address always uses 127.0.0.1, which is where Catervas listens on a person's own computer.
 */

/** Visibility's fixed application id, which WordPress shows beside each password it made for Visibility. */
export const WORDPRESS_APP_ID = "4f6c2b1e-8d3a-4e5b-9c7d-2a1f0e9b8c6d";
export const WORDPRESS_APP_NAME = "Catervas Visibility";
const SIGN_IN_MS = 10 * 60_000;

export interface WordPressPerson {
  personId: string;
  /** The person's name on WordPress, which WordPress shows as the author. */
  name: string;
  userLogin: string;
  roles: string[];
  /** False for a Contributor, who can only send a post for review. */
  canPublish: boolean;
  connectedAt: number;
}

export interface WordPressView {
  siteUrl: string | null;
  people: WordPressPerson[];
  /** The person who asks: their own account on the site, or null. */
  me: WordPressPerson | null;
  /** Whether Connect WordPress is offered here; where it is not, a person pastes an application password. */
  browserSignIn: boolean;
}

export const WordPressPasteInput = z.object({
  user: z.string().trim().min(1, "Write your WordPress user name.").max(200),
  password: z.string().trim().min(16, "This does not look like an application password.").max(200),
});

/**
 * Why a site address is refused, or null when it may be used. Only http and https, no user name or password in the
 * address, and no private network address other than this computer's own, where a person may run WordPress to try it.
 */
export function siteRefusal(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return "Write the address of your WordPress site in full, such as https://example.com.";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "The address of your WordPress site starts with https://.";
  if (url.username || url.password) return "Leave the user name and password out of the address.";
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const loopback = host === "127.0.0.1" || host === "::1" || host === "localhost";
  if (url.protocol === "http:" && !loopback) return "Use the https:// address of your WordPress site, so that your password never travels in the clear.";
  const privateIp = /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(host) || /^(fc|fd|fe80)/.test(host);
  if (privateIp) return "Visibility does not reach addresses of a private network, other than this computer's own.";
  return null;
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeHref = (href: string) => (/^(https?:|mailto:|\/|#)/i.test(href.trim()) ? escapeHtml(href.trim()) : "#");

/** A draft's Markdown as clean HTML for WordPress: every text escaped, and links only to web, mail or the same site. */
export function markdownToHtml(markdown: string): string {
  const tree = fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  const inline = (nodes: PhrasingContent[]): string => nodes.map(phrase).join("");
  const phrase = (node: PhrasingContent): string => {
    switch (node.type) {
      case "text":
        return escapeHtml(node.value);
      case "strong":
        return `<strong>${inline(node.children)}</strong>`;
      case "emphasis":
        return `<em>${inline(node.children)}</em>`;
      case "delete":
        return `<del>${inline(node.children)}</del>`;
      case "inlineCode":
        return `<code>${escapeHtml(node.value)}</code>`;
      case "break":
        return "<br>";
      case "link":
        return `<a href="${safeHref(node.url)}">${inline(node.children)}</a>`;
      case "image":
        return `<img src="${safeHref(node.url)}" alt="${escapeHtml(node.alt ?? "")}">`;
      default:
        return "value" in node && typeof node.value === "string" ? escapeHtml(node.value) : "";
    }
  };
  const block = (node: RootContent | Nodes): string => {
    switch (node.type) {
      case "heading":
        return `<h${node.depth}>${inline(node.children)}</h${node.depth}>`;
      case "paragraph":
        return `<p>${inline(node.children)}</p>`;
      case "blockquote":
        return `<blockquote>${node.children.map(block).join("\n")}</blockquote>`;
      case "list": {
        const tag = node.ordered ? "ol" : "ul";
        return `<${tag}>${node.children.map((item) => `<li>${item.children.map((child) => (child.type === "paragraph" ? inline(child.children) : block(child))).join("")}</li>`).join("")}</${tag}>`;
      }
      case "code":
        return `<pre><code>${escapeHtml(node.value)}</code></pre>`;
      case "thematicBreak":
        return "<hr>";
      case "table": {
        const [head, ...rows] = node.children;
        const cells = (row: typeof head, tag: string) => (row ? `<tr>${row.children.map((cell) => `<${tag}>${inline(cell.children)}</${tag}>`).join("")}</tr>` : "");
        return `<table><thead>${cells(head, "th")}</thead><tbody>${rows.map((row) => cells(row, "td")).join("")}</tbody></table>`;
      }
      case "html":
        return `<p>${escapeHtml(node.value)}</p>`;
      default:
        return "";
    }
  };
  return tree.children.map(block).filter((part) => part !== "").join("\n");
}

/** WordPress's refusal in plain words, by its own error code. */
export function wordPressSaid(status: number | null, body: unknown): string {
  const code = typeof (body as { code?: unknown })?.code === "string" ? (body as { code: string }).code : "";
  const message = typeof (body as { message?: unknown })?.message === "string" ? (body as { message: string }).message.replace(/<[^>]*>/g, "") : "";
  if (status === null) return "Catervas could not reach your WordPress site. Check its address, then try again.";
  if (status === 401 || code === "rest_not_logged_in" || code === "incorrect_password" || code === "invalid_username") {
    return "WordPress no longer accepts your application password. Connect WordPress again.";
  }
  if (code === "rest_cannot_publish") return "WordPress refused the post. Your account is a Contributor, so it can only send posts for review. The draft stays a draft.";
  if (code === "rest_cannot_create") return "WordPress refused the post. Your account may not write posts on this site. The draft stays a draft.";
  if (code === "application_passwords_disabled") return "Application passwords are switched off on this WordPress site, often by a security plugin. Ask the site's administrator to switch them on.";
  return `WordPress refused the request${message ? `. WordPress said: ${message}` : ` (${status})`}.`;
}

/** A WordPress sign-in under way: who pressed Connect WordPress, in which workspace, for which site, and when. */
export interface WordPressSignIn {
  groupId: string;
  personId: string;
  siteUrl: string;
  at: number;
}

export class VisibilityWordPress {
  /** Sign-ins begun, by their one-time state. */
  private readonly pending: PendingStates<WordPressSignIn>;

  constructor(
    private readonly store: Store,
    private readonly vault: Secrets,
    /** Catervas's own address, to which WordPress sends the browser back. */
    private readonly baseUrl: () => string,
    private readonly now: () => number = Date.now,
    private readonly fetcher: typeof fetch = (input, init) => fetch(input, init),
    /** Where sign-ins under way are kept and where WordPress sends the browser back, where the host differs. */
    private readonly host: VisibilitySignInHost<WordPressSignIn> = {},
  ) {
    this.pending = host.pending ?? memoryStates();
  }

  private key(groupId: string, personId: string): string {
    return `agent/${groupId}/visibility/wordpress/${personId}`;
  }

  view(groupId: string, personId: string | null): WordPressView {
    const site = this.store.visibilityWordPressSite(groupId);
    const people = this.store.visibilityWordPressPeople(groupId);
    return { siteUrl: site?.siteUrl ?? null, people, me: people.find((person) => person.personId === personId) ?? null, browserSignIn: this.host.browserSignIn !== false };
  }

  /**
   * Keep the site's address, after WordPress says it offers application passwords. Changing the site forgets every
   * person's account, which belonged to the old one.
   */
  async setSite(groupId: string, address: string): Promise<void> {
    const refusal = siteRefusal(address);
    if (refusal) throw new CatervasError(400, refusal);
    const siteUrl = address.trim().replace(/\/+$/, "");
    const index = await this.call("GET", `${siteUrl}/wp-json/`, null);
    if (index.status !== 200 || typeof index.body !== "object" || index.body === null) {
      throw new CatervasError(400, index.status === null ? wordPressSaid(null, null) : "This address does not answer as a WordPress site. Check it, then try again.");
    }
    const authorization = (index.body as { authentication?: { "application-passwords"?: { endpoints?: { authorization?: unknown } } } }).authentication?.["application-passwords"]?.endpoints?.authorization;
    if (typeof authorization !== "string") {
      throw new CatervasError(400, "This WordPress site does not offer application passwords. It needs WordPress 5.6 or later, and some security plugins switch them off.");
    }
    // The address comes from the site and is opened in the person's browser, so it must be a plain web address too.
    if (siteRefusal(authorization) !== null) throw new CatervasError(400, "This WordPress site names an address for approving applications that Visibility cannot open.");
    const before = this.store.visibilityWordPressSite(groupId);
    if (before && before.siteUrl !== siteUrl) this.forgetEveryone(groupId);
    this.store.setVisibilityWordPressSite(groupId, { siteUrl, authorizationUrl: authorization });
  }

  forgetEveryone(groupId: string): void {
    for (const person of this.store.visibilityWordPressPeople(groupId)) this.disconnect(groupId, person.personId);
  }

  /** The address of WordPress's page that approves Visibility, for the person who presses Connect WordPress. */
  connect(groupId: string, personId: string): string {
    const site = this.store.visibilityWordPressSite(groupId);
    if (!site) throw new CatervasError(400, "Choose your WordPress site first, under Settings in Visibility.");
    if (this.host.browserSignIn === false) {
      throw new CatervasError(400, "Here you connect WordPress by pasting an application password: in WordPress, open your profile, make an application password named Catervas Visibility, and paste it under Settings in Visibility.");
    }
    for (const [state, begun] of [...this.pending.entries()]) if (begun.at + SIGN_IN_MS < this.now()) this.pending.delete(state);
    const state = randomBytes(24).toString("base64url");
    this.pending.set(state, { groupId, personId, siteUrl: site.siteUrl, at: this.now() });
    const back = this.host.backUrl
      ? this.host.backUrl(groupId, state)
      : `${this.baseUrl().replace(/\/\/localhost(?=[:/]|$)/, "//127.0.0.1").replace(/\/+$/, "")}/api/visibility/wordpress/back/${state}`;
    const url = new URL(site.authorizationUrl);
    url.searchParams.set("app_name", WORDPRESS_APP_NAME);
    url.searchParams.set("app_id", WORDPRESS_APP_ID);
    url.searchParams.set("success_url", back);
    url.searchParams.set("reject_url", `${back}?rejected=1`);
    return url.toString();
  }

  /** WordPress sends the browser back with the account's name and its new application password. */
  async completeSignIn(state: string, query: { user_login?: string; password?: string; site_url?: string; rejected?: string }): Promise<WordPressPerson> {
    const begun = this.pending.get(state);
    this.pending.delete(state);
    if (!begun || begun.at + SIGN_IN_MS < this.now()) throw new CatervasError(400, "This sign-in is too old or was used already. Press Connect WordPress again.");
    if (query.rejected || !query.user_login || !query.password) throw new CatervasError(400, "WordPress did not approve Visibility. You can close this tab and press Connect WordPress again.");
    return this.keep(begun.groupId, begun.personId, query.user_login, query.password);
  }

  /** The second way: a person pastes an application password they made in their WordPress profile. */
  async paste(groupId: string, personId: string, body: unknown): Promise<WordPressPerson> {
    const { user, password } = WordPressPasteInput.parse(body);
    return this.keep(groupId, personId, user, password);
  }

  disconnect(groupId: string, personId: string): void {
    this.vault.set(this.key(groupId, personId), "");
    this.store.deleteVisibilityWordPressPerson(groupId, personId);
  }

  /** Check the account with WordPress, then keep it: the password in the vault, the rest in the store. */
  private async keep(groupId: string, personId: string, user: string, password: string): Promise<WordPressPerson> {
    const site = this.store.visibilityWordPressSite(groupId);
    if (!site) throw new CatervasError(400, "Choose your WordPress site first, under Settings in Visibility.");
    const me = await this.call("GET", `${site.siteUrl}/wp-json/wp/v2/users/me?context=edit`, { user, password });
    if (me.status !== 200 || typeof me.body !== "object" || me.body === null) throw new CatervasError(400, wordPressSaid(me.status, me.body));
    const body = me.body as { name?: unknown; slug?: unknown; roles?: unknown; capabilities?: Record<string, unknown> };
    const roles = Array.isArray(body.roles) ? body.roles.filter((role): role is string => typeof role === "string") : [];
    const person: WordPressPerson = {
      personId,
      name: typeof body.name === "string" && body.name !== "" ? body.name : user,
      userLogin: user,
      roles,
      canPublish: body.capabilities?.publish_posts === true,
      connectedAt: this.now(),
    };
    this.vault.set(this.key(groupId, personId), JSON.stringify({ user, password }));
    this.store.putVisibilityWordPressPerson(groupId, person);
    return person;
  }

  /** Publish a post on the site with the person's own account, so that WordPress names them as the author. */
  async publish(groupId: string, personId: string, post: { title: string; description: string; slug: string; markdown: string }): Promise<{ id: number; link: string }> {
    const site = this.store.visibilityWordPressSite(groupId);
    if (!site) throw new CatervasError(400, "Choose your WordPress site first, under Settings in Visibility.");
    const kept = this.vault.get(this.key(groupId, personId));
    if (!kept) throw new CatervasError(400, "Connect your own WordPress account first. WordPress names the person who publishes as the author.");
    const account = JSON.parse(kept) as { user: string; password: string };
    const sent = await this.call("POST", `${site.siteUrl}/wp-json/wp/v2/posts`, account, {
      title: post.title,
      content: markdownToHtml(post.markdown),
      excerpt: post.description,
      slug: post.slug,
      status: "publish",
    });
    if (sent.status !== 201 || typeof (sent.body as { id?: unknown })?.id !== "number") throw new CatervasError(sent.status === 401 ? 409 : 400, wordPressSaid(sent.status, sent.body));
    const made = sent.body as { id: number; link?: unknown };
    // The post's address comes from the site and is shown as a link, so only a plain web address is kept.
    const link = typeof made.link === "string" && /^https?:\/\//i.test(made.link) ? made.link : `${site.siteUrl}/?p=${made.id}`;
    return { id: made.id, link };
  }

  private async call(method: string, url: string, account: { user: string; password: string } | null, payload?: unknown): Promise<{ status: number | null; body: unknown }> {
    try {
      const response = await this.fetcher(url, {
        method,
        // With the password, a redirect is never followed, so that it cannot carry the password to another address.
        // A redirect then answers as itself and is refused as any answer that is not WordPress's. ("error" here would
        // be refused by Cloudflare's runtime, which runs Visibility in the cloud.)
        redirect: account ? "manual" : "follow",
        headers: {
          accept: "application/json",
          "user-agent": "Catervas Visibility",
          ...(account && { authorization: `Basic ${Buffer.from(`${account.user}:${account.password.replace(/\s+/g, "")}`).toString("base64")}` }),
          ...(payload !== undefined && { "content-type": "application/json" }),
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      });
      return { status: response.status, body: await response.json().catch(() => null) };
    } catch {
      return { status: null, body: null };
    }
  }
}
