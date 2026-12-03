import { describe, expect, it } from "vitest";
import type { ConnectorConfig } from "@catervas/core";
import { appProviderOf, needsOwnApp, opensTab, type OwnAppView } from "../src/ownApps";
import { setupSteps } from "../src/OwnAppSetup";

const view = (provider: OwnAppView["provider"], ready: boolean, relay = false): OwnAppView => ({ provider, ready, clientId: ready ? "id" : null, fixed: false, relay, returnAddress: null, manifest: null });

describe("the person's own apps with each service", () => {
  it("asks for an app only where this Catervas asks for them, once it knows the app is missing", () => {
    const apps = [view("microsoft", false), view("github", true)];
    expect(needsOwnApp(true, apps, "microsoft")).toBe(true);
    expect(needsOwnApp(true, apps, "github")).toBe(false);
    // The cloud keeps Catervas's own apps, and a list not read yet asks for nothing.
    expect(needsOwnApp(false, apps, "microsoft")).toBe(false);
    expect(needsOwnApp(true, null, "microsoft")).toBe(false);
  });

  it("asks for no app where Catervas's sign-in relay at catervas.com is ready for the service", () => {
    expect(needsOwnApp(true, [view("google", false, true)], "google")).toBe(false);
    expect(needsOwnApp(true, [view("google", false, false)], "google")).toBe(true);
  });

  it("knows which connectors sign in with an app of the person's own", () => {
    const http = (more: Partial<Extract<ConnectorConfig, { kind: "http" }>>) =>
      ({ kind: "http", name: "x", url: "https://slack.com/api", headers: [], signIn: true, ...more }) as ConnectorConfig;
    expect(appProviderOf(http({ slack: { scopes: ["search:read"] } }))).toBe("slack");
    expect(appProviderOf(http({ google: { scopes: ["calendar.readonly"] } }))).toBe("google");
    expect(appProviderOf(http({ microsoft: { scopes: ["Calendars.Read"] } }))).toBe("microsoft");
    expect(appProviderOf(http({}))).toBeNull();
  });

  it("opens a sign-in tab for every service but GitHub, whose sign-in is a code", () => {
    expect(["microsoft", "google", "slack", "github"].map((provider) => opensTab(provider as OwnAppView["provider"]))).toEqual([true, true, true, false]);
  });

  it("gives short numbered steps for each service", () => {
    for (const provider of ["microsoft", "google", "slack", "github"] as const) {
      const { steps } = setupSteps(provider, { returnAddress: "http://localhost:4777/api/oauth/callback", manifest: "{}" });
      expect(steps.length).toBeGreaterThanOrEqual(6);
      expect(steps.length).toBeLessThanOrEqual(9);
    }
  });
});
