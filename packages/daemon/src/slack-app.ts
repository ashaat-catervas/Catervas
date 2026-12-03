import { CatervasError } from "./errors.js";

/**
 * The app with Slack that Catervas signs people in to Slack with, for the Slack connector (slack-messages.ts). It is
 * not the Slack chat bridge (slack.ts), where each agent has a Slack app of the person's own.
 *
 * Slack asks every program that reads a person's messages to be registered with it, and lets no program introduce
 * itself. The Catervas people install themselves carries no app of its own (owner, 27 November 2026): the person
 * makes one at api.slack.com from the manifest the dashboard shows, which turns on the one-time code check (PKCE),
 * and pastes its Client ID into Catervas (own-apps.ts). They then approve on Slack's own page with their own Slack
 * account, and the agent reads Slack as that person. Only user permissions are asked for ("user_scope"), never a
 * bot's.
 *
 * Only the app's ID is needed, and it is public. Slack lets an app on a person's own computer sign in with PKCE and
 * no secret, and a secret must not be sent with it.
 *
 * Slack's reference: https://docs.slack.dev/authentication/using-pkce
 */

export interface SlackEndpoints {
  /** Slack's page where the person approves. */
  authorizationEndpoint: string;
  /** Where the one-time code, and later the renewal key, is exchanged: Slack's oauth.v2.access. */
  tokenEndpoint: string;
  /** A stand-in for Slack's Web API, for tests. Left out, only Slack's own address is used. */
  serviceOrigin?: string;
}

export const SLACK_ENDPOINTS: SlackEndpoints = {
  authorizationEndpoint: "https://slack.com/oauth/v2/authorize",
  tokenEndpoint: "https://slack.com/api/oauth.v2.access",
};

export interface SlackClient {
  clientId: string;
}

export class SlackApp {
  private readonly app: () => SlackClient | null;

  constructor(
    app: SlackClient | null | (() => SlackClient | null),
    readonly endpoints: SlackEndpoints = SLACK_ENDPOINTS,
    /** True where the person can register an app of their own from the dashboard, as on their own computer. */
    readonly settable = false,
  ) {
    this.app = typeof app === "function" ? app : () => app;
  }

  /** True when this copy of Catervas has a Slack app to sign in with. */
  get available(): boolean {
    return this.app() !== null;
  }

  /** True when a Slack sign-in is shown: there is an app, or the person can register one first. */
  get offered(): boolean {
    return this.settable || this.available;
  }

  /**
   * A Slack sign-in is only ever sent to Slack's Web API, at https://slack.com/api. Without this, a connector added
   * by hand with Slack's permissions and some other address would hand the person's Slack sign-in to that address.
   */
  checkService(url: string): void {
    const target = new URL(url);
    const slack =
      target.protocol === "https:" &&
      target.hostname === "slack.com" &&
      target.port === "" &&
      (target.pathname === "/api" || target.pathname.startsWith("/api/"));
    const standIn = this.endpoints.serviceOrigin !== undefined && target.origin === this.endpoints.serviceOrigin;
    if (!slack && !standIn) {
      throw new CatervasError(400, "A connector that signs in with Slack can only be reached at Slack's own address, https://slack.com/api.");
    }
  }

  /** The app to sign in with, or a plain refusal when this copy of Catervas has none yet. */
  client(): SlackClient & { clientSecret?: string } {
    const app = this.app();
    if (!app) {
      throw new CatervasError(400, "Slack sign-in needs an app of your own with Slack first. Press the sign-in button to see the steps.");
    }
    return app;
  }
}
