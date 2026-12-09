import { CatervasError } from "./errors.js";

/*
 * The calls Catervas makes to a person's own Cloudflare account for email with a workspace's own domains (owner,
 * 5 December 2026, changed 8 December 2026). The person signs Catervas in to that account through Catervas's sign-in
 * relay, and these calls use that sign-in. They list the account's domains, read a domain's mail records, switch on
 * Cloudflare's email service (Email Routing) for a domain, add the workspace's Catervas address as a forward address
 * of the account, and make one rule for each alias that forwards its mail to that address. The Catervas mail Worker,
 * in Catervas's own account, receives it there (domain-mail.ts). Catervas places no program in the person's account.
 *
 * Each call's permission is named in CLOUDFLARE_SCOPES, the only ones Catervas asks Cloudflare for.
 */

/** The permissions Catervas asks a person's Cloudflare account for, as Cloudflare names them. */
export const CLOUDFLARE_SCOPES = [
  // GET /zones, the account's domains, each with the account it is in.
  "zone.read",
  // GET /zones/:zone/dns_records, to see whether a domain already receives mail elsewhere.
  "dns.read",
  // Email Routing's settings of a domain, to switch it on.
  "zone-settings.write",
  // A rule for each alias, and reading the rules already there.
  "email-routing-rule.write",
  // The workspace's Catervas address as a forward address of the account ("Email Routing Addresses Write").
  "email-routing-address.write",
  // A renewal key, so that the sign-in lasts.
  "offline_access",
] as const;

export const CLOUDFLARE_API = "https://api.cloudflare.com/client/v4";

/** A domain (zone) in the person's Cloudflare account. */
export interface CloudflareZone {
  id: string;
  name: string;
  accountId: string;
  accountName: string;
}

/** A mail record of a domain. */
export interface MailRecord {
  name: string;
  content: string;
}

/** The address of Cloudflare's own mail servers, which a domain's mail records name once Email Routing is on. */
export const CLOUDFLARE_MAIL_HOST = /(^|\.)mx\.cloudflare\.net\.?$/i;

/** How a call reaches Cloudflare with the workspace's sign-in. Tests give their own. */
export type CloudflareSend = (method: string, path: string, body?: unknown, raw?: FormData) => Promise<unknown>;

/**
 * A call to Cloudflare's API with a sign-in. Cloudflare wraps every answer as { success, errors, result }; a refusal
 * is said in plain words with Cloudflare's own message, so that the person knows what to change.
 */
export function cloudflareSender(
  token: (forceRenew: boolean) => Promise<string>,
  fetchImpl: (input: string, init?: RequestInit) => Promise<Response> = (input, init) => fetch(input, init),
  base = CLOUDFLARE_API,
): CloudflareSend {
  return async (method, path, body, raw) => {
    const call = async (forceRenew: boolean) => {
      const accessToken = await token(forceRenew);
      try {
        return await fetchImpl(`${base}${path}`, {
          method,
          headers: {
            authorization: `Bearer ${accessToken}`,
            accept: "application/json",
            ...(body !== undefined && !raw && { "content-type": "application/json" }),
          },
          body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        throw new CatervasError(502, "Catervas could not reach Cloudflare. Try again in a moment.");
      }
    };
    let response = await call(false);
    // A short-lived key that ran out is renewed once.
    if (response.status === 401) response = await call(true);
    const text = await response.text();
    let data: { success?: boolean; errors?: Array<{ code?: number; message?: string }>; result?: unknown } | null = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    if (!response.ok || data?.success === false) {
      const said = data?.errors?.map((each) => each.message).filter(Boolean).join(" ") || `status ${response.status}`;
      const status = response.status === 401 || response.status === 403 ? 403 : response.status === 404 ? 404 : response.status >= 500 ? 502 : 409;
      throw Object.assign(new CatervasError(status, `Cloudflare refused: ${said.slice(0, 400)}`), { cloudflareStatus: response.status });
    }
    return data?.result ?? null;
  };
}

/** The calls themselves, each with the one permission it needs. */
export class CloudflareApi {
  constructor(private readonly send: CloudflareSend) {}

  /** Every domain of the accounts the sign-in reaches, with the account each is in. */
  async zones(): Promise<CloudflareZone[]> {
    const zones: CloudflareZone[] = [];
    for (let page = 1; page <= 20; page++) {
      const result = (await this.send("GET", `/zones?per_page=50&page=${page}&status=active`)) as Array<{
        id: string;
        name: string;
        account?: { id?: string; name?: string };
      }> | null;
      const list = Array.isArray(result) ? result : [];
      for (const zone of list) {
        if (typeof zone.id !== "string" || typeof zone.name !== "string" || typeof zone.account?.id !== "string") continue;
        zones.push({ id: zone.id, name: zone.name, accountId: zone.account.id, accountName: zone.account.name ?? zone.account.id });
      }
      if (list.length < 50) break;
    }
    return zones;
  }

  /** The mail records (MX) of one name in a domain. */
  async mailRecords(zoneId: string, name: string): Promise<MailRecord[]> {
    const result = (await this.send("GET", `/zones/${enc(zoneId)}/dns_records?type=MX&name.exact=${encodeURIComponent(name)}&per_page=100`)) as Array<{
      name?: string;
      content?: string;
    }> | null;
    return (Array.isArray(result) ? result : []).flatMap((record) =>
      typeof record.content === "string" ? [{ name: record.name ?? name, content: record.content }] : [],
    );
  }

  /** Switch on Email Routing for a domain or a subdomain of it: Cloudflare adds and locks its mail records itself. */
  async enableRouting(zoneId: string, name: string): Promise<void> {
    await this.send("POST", `/zones/${enc(zoneId)}/email/routing/dns`, { name });
  }

  /** Make a rule that forwards the mail of one address to a forward address of the account. Answers with the rule's id. */
  async addRule(zoneId: string, address: string, forwardTo: string): Promise<string> {
    const result = (await this.send("POST", `/zones/${enc(zoneId)}/email/routing/rules`, {
      name: `Catervas: ${address}`.slice(0, 256),
      enabled: true,
      matchers: [{ type: "literal", field: "to", value: address }],
      actions: [{ type: "forward", value: [forwardTo] }],
    })) as { id?: string } | null;
    if (typeof result?.id !== "string") throw new CatervasError(502, "Cloudflare did not say which rule it made.");
    return result.id;
  }

  /** The addresses that the domain's rules already match, each with its rule's id. */
  async ruleAddresses(zoneId: string): Promise<Array<{ id: string; address: string }>> {
    const found: Array<{ id: string; address: string }> = [];
    for (let page = 1; page <= 20; page++) {
      const result = (await this.send("GET", `/zones/${enc(zoneId)}/email/routing/rules?per_page=50&page=${page}`)) as Array<{
        id?: string;
        matchers?: Array<{ type?: string; value?: string }>;
      }> | null;
      const list = Array.isArray(result) ? result : [];
      for (const rule of list) {
        for (const matcher of rule.matchers ?? []) {
          if (matcher.type === "literal" && typeof matcher.value === "string" && typeof rule.id === "string") found.push({ id: rule.id, address: matcher.value.toLowerCase() });
        }
      }
      if (list.length < 50) break;
    }
    return found;
  }

  /** Remove one rule Catervas made. A rule that is already gone is not a fault. */
  async removeRule(zoneId: string, ruleId: string): Promise<void> {
    try {
      await this.send("DELETE", `/zones/${enc(zoneId)}/email/routing/rules/${enc(ruleId)}`);
    } catch (error) {
      if ((error as { cloudflareStatus?: number }).cloudflareStatus !== 404) throw error;
    }
  }

  /** The account's forward addresses (destination addresses), each with the time it was confirmed, or null. */
  async destinations(accountId: string): Promise<Destination[]> {
    const found: Destination[] = [];
    for (let page = 1; page <= 20; page++) {
      const result = (await this.send("GET", `/accounts/${enc(accountId)}/email/routing/addresses?per_page=50&page=${page}`)) as RawDestination[] | null;
      const list = Array.isArray(result) ? result : [];
      for (const each of list) {
        const shaped = destination(each);
        if (shaped) found.push(shaped);
      }
      if (list.length < 50) break;
    }
    return found;
  }

  /** One forward address of the account, or null when it is gone. */
  async destination(accountId: string, id: string): Promise<Destination | null> {
    try {
      return destination((await this.send("GET", `/accounts/${enc(accountId)}/email/routing/addresses/${enc(id)}`)) as RawDestination | null);
    } catch (error) {
      if ((error as { cloudflareStatus?: number }).cloudflareStatus === 404) return null;
      throw error;
    }
  }

  /** Add a forward address to the account. Cloudflare then sends a confirmation email to it. */
  async addDestination(accountId: string, email: string): Promise<Destination> {
    const made = destination((await this.send("POST", `/accounts/${enc(accountId)}/email/routing/addresses`, { email })) as RawDestination | null);
    if (!made) throw new CatervasError(502, "Cloudflare did not say which forward address it added.");
    return made;
  }

  /**
   * Remove a forward address. Answers false when Cloudflare refuses: it keeps an address that was added only minutes
   * ago (9 December 2026, "Destination address has been created too recently"). Such an address leads to no mailbox
   * any more, so the Catervas mail Worker refuses what it forwards, and the person can remove it in Cloudflare later.
   */
  async removeDestination(accountId: string, id: string): Promise<boolean> {
    try {
      await this.send("DELETE", `/accounts/${enc(accountId)}/email/routing/addresses/${enc(id)}`);
      return true;
    } catch (error) {
      const status = (error as { cloudflareStatus?: number }).cloudflareStatus;
      if (status === 404) return true;
      if (status === 429 || status === 409 || status === 400) return false;
      throw error;
    }
  }
}

/** A forward address of an account (Cloudflare's "destination address"). */
export interface Destination {
  id: string;
  email: string;
  /** When the person opened Cloudflare's confirmation link; null until then. */
  verified: string | null;
}

interface RawDestination {
  id?: string;
  email?: string;
  verified?: string | null;
}

function destination(raw: RawDestination | null): Destination | null {
  if (!raw || typeof raw.id !== "string" || typeof raw.email !== "string") return null;
  return { id: raw.id, email: raw.email.toLowerCase(), verified: typeof raw.verified === "string" && raw.verified !== "" ? raw.verified : null };
}

const enc = (value: string) => encodeURIComponent(value);
