import { LONGEST_WAIT_MS, type CallLimits, type LimitedService } from "./call-limits.js";
import { CatervasError } from "./errors.js";
import type { CalendarRequest } from "./google-calendar.js";

/** Which of Catervas's limits a request counts against: the service, and the sign-in it is made with. */
export interface CountedAs {
  limits: Pick<CallLimits, "run">;
  service: LimitedService;
  who: string;
}

/** How long the service asks Catervas to wait, from its Retry-After, when that is short enough to wait for. */
export function shortWait(response: Response): number | null {
  const seconds = Number(response.headers.get("retry-after"));
  if (!Number.isFinite(seconds) || seconds < 0 || seconds * 1000 > LONGEST_WAIT_MS) return null;
  return Math.max(seconds * 1000, 1000);
}

/**
 * A request to a Google or Microsoft service with a sign-in that `target` gives: an agent's connector, or a
 * workspace's own calendar sign-in. When the service says the short-lived key has run out, it is renewed once and
 * the request is tried again. `signedOut` is what a refusal of the sign-in itself says. Each call is counted against
 * Catervas's limits for the service and sign-in in `counted`; when the service itself says to wait a little, Catervas
 * waits and asks once more.
 */
export function signedInRequest(
  target: (forceRenew: boolean) => Promise<{ url: string; accessToken: string }>,
  maker: string,
  signedOut: string,
  counted?: CountedAs,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((settle) => setTimeout(settle, ms)),
): CalendarRequest {
  return async (method, path, options = {}) => {
    const call = async (forceRenew: boolean) => {
      const { url: base, accessToken } = await target(forceRenew);
      const url = new URL(`${base.replace(/\/$/, "")}${path}`);
      for (const [name, value] of Object.entries(options.query ?? {})) url.searchParams.set(name, value);
      try {
        return await fetch(url, {
          method,
          headers: {
            authorization: `Bearer ${accessToken}`,
            accept: "application/json",
            ...(options.body !== undefined && { "content-type": "application/json" }),
            ...options.headers,
          },
          ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
          signal: AbortSignal.timeout(20_000),
        });
      } catch {
        throw new CatervasError(502, `Catervas could not reach ${maker}.`);
      }
    };
    const send = (forceRenew: boolean) => (counted ? counted.limits.run(counted.service, counted.who, () => call(forceRenew)) : call(forceRenew));
    let response = await send(false);
    // The service says the short-lived key has run out: renew it once and try again.
    if (response.status === 401) response = await send(true);
    // The service asks Catervas to slow down for a few seconds: wait as it says, and ask once more.
    if (response.status === 429) {
      const wait = shortWait(response);
      if (wait !== null) {
        await sleep(wait);
        response = await send(false);
      }
    }
    const data: any = await response.json().catch(() => null);
    if (response.ok) return data;
    const said = typeof data?.error?.message === "string" ? ` ${maker} said: ${data.error.message}` : "";
    // Google answers 410 for an event that was deleted there.
    if (response.status === 404 || response.status === 410) throw new CatervasError(response.status, `${maker} found no such calendar or event.${said}`);
    if (response.status === 403 || response.status === 429) {
      throw new CatervasError(response.status, `${maker} refused this request, perhaps because it was asked too often or the calendar is not shared with this account.${said}`);
    }
    if (response.status === 401) throw new CatervasError(401, signedOut);
    throw new CatervasError(502, `${maker} could not answer (${response.status}).${said}`);
  };
}
