import crypto from "node:crypto";
import { CatervasError } from "./errors.js";

/**
 * OpenRouter's own sign-in for apps (openrouter.ai/docs, "OAuth PKCE"), which Catervas runs itself: it needs no app
 * registered with OpenRouter and no client ID. Catervas sends the browser to OpenRouter with a challenge, OpenRouter
 * sends it back to Catervas with a one-time code, and Catervas trades the code and the secret behind the challenge
 * for a key, which it keeps as a saved account. Each start of a sign-in has a random state, which is good once, for
 * ten minutes and for one agent only, so a code that arrives without a matching state is refused.
 */
export interface OpenRouterSignInOptions {
  /** Where OpenRouter sends the browser back to, on this Catervas. */
  returnTo: () => string;
  /** OpenRouter's own site, or a stand-in in the tests. */
  site?: string;
  /** The time, which the tests can move. */
  now?: () => number;
}

const LIFETIME_MS = 10 * 60_000;

const base64url = (bytes: Buffer) => bytes.toString("base64url");

export class OpenRouterSignIn {
  private readonly pending = new Map<string, { agentId: string; verifier: string; expires: number }>();
  private readonly site: string;
  private readonly now: () => number;

  constructor(private readonly options: OpenRouterSignInOptions) {
    this.site = options.site ?? "https://openrouter.ai";
    this.now = options.now ?? Date.now;
  }

  /** The OpenRouter page to open for one agent's sign-in. */
  begin(agentId: string): string {
    for (const [state, entry] of this.pending) if (entry.expires < this.now()) this.pending.delete(state);
    const state = base64url(crypto.randomBytes(24));
    const verifier = base64url(crypto.randomBytes(32));
    const challenge = base64url(crypto.createHash("sha256").update(verifier).digest());
    this.pending.set(state, { agentId, verifier, expires: this.now() + LIFETIME_MS });
    const back = new URL(this.options.returnTo());
    back.searchParams.set("state", state);
    const page = new URL("/auth", this.site);
    page.searchParams.set("callback_url", back.toString());
    page.searchParams.set("code_challenge", challenge);
    page.searchParams.set("code_challenge_method", "S256");
    return page.toString();
  }

  /** Trade the code OpenRouter sent back for a key. The state is used up whether or not this succeeds. */
  async complete(state: string, code: string): Promise<{ agentId: string; key: string }> {
    const entry = this.pending.get(state);
    this.pending.delete(state);
    if (!entry || entry.expires < this.now()) {
      throw new CatervasError(400, "This sign-in has expired or was already used. Start it again from Catervas.");
    }
    let answer: Response;
    try {
      answer = await fetch(new URL("/api/v1/auth/keys", this.site), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, code_verifier: entry.verifier, code_challenge_method: "S256" }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      throw new CatervasError(502, `OpenRouter could not be reached: ${(error as Error).message}`);
    }
    const body = (await answer.json().catch(() => null)) as { key?: unknown } | null;
    if (!answer.ok || typeof body?.key !== "string" || body.key === "") {
      throw new CatervasError(502, `OpenRouter did not give a key (it answered ${answer.status}).`);
    }
    return { agentId: entry.agentId, key: body.key };
  }
}
