import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { afterCheck, attemptWords, CODE_RAN_OUT, connectorWords, gitHubWords, signsInFromBrowser, type CloudConnector } from "../src/cloudSignIn";

describe("signing a cloud agent in", () => {
  it("says whether the agent is signed in to GitHub, and as whom", () => {
    expect(gitHubWords({ saved: false }, "Ada")).toBe("Ada is not signed in to GitHub, so it cannot read or push to your repositories.");
    expect(gitHubWords({ saved: true, account: { login: "octo", at: 1 } }, "Ada")).toBe("Ada is signed in to GitHub as octo.");
    expect(gitHubWords({ saved: true, account: null }, "Ada")).toBe("Ada is signed in to GitHub.");
  });

  it("tells the person what to do with the code, and what happened after", () => {
    const waiting = { id: "a", userCode: "ABCD-1234", verificationUri: "https://github.com/login/device", status: "waiting" as const };
    expect(attemptWords(waiting)).toMatch(/Type this code on GitHub and confirm it/);
    expect(attemptWords({ ...waiting, status: "done" })).toMatch(/^Signed in/);
    expect(attemptWords({ ...waiting, status: "failed", error: "The code ran out of time." })).toBe("The code ran out of time.");
  });

  it("keeps looking after a look that failed, and ends when the code's time is up", () => {
    const waiting = { id: "a", userCode: "ABCD-1234", verificationUri: "https://github.com/login/device", status: "waiting" as const, expiresAt: 1000 };
    expect(afterCheck(waiting, undefined, 500)).toEqual(waiting);
    expect(afterCheck(waiting, { ...waiting, status: "done" }, 500).status).toBe("done");
    expect(afterCheck(waiting, undefined, 1000)).toMatchObject({ status: "failed", error: CODE_RAN_OUT });
  });

  it("offers Sign in only for a connector that signs in from the browser", () => {
    const web: CloudConnector = { name: "notion", kind: "web", keyKept: "", signedIn: false };
    const program: CloudConnector = { name: "stripe", kind: "program", keyKept: "Its key is kept outside the agent's computer." };
    expect(signsInFromBrowser(web)).toBe(true);
    expect(signsInFromBrowser(program)).toBe(false);
    expect(connectorWords(web)).toBe("Not signed in yet.");
    expect(connectorWords({ ...web, signedIn: true })).toBe("Signed in.");
    // A service that takes a key has no sign-in: its row says where the key is kept and offers no Sign in.
    const keyed = { ...web, keyed: true, keyKept: "Its key is kept outside the container." };
    expect(signsInFromBrowser(keyed)).toBe(false);
    expect(connectorWords(keyed)).toBe("Its key is kept outside the container.");
    expect(connectorWords(program)).toBe(program.keyKept);
  });

  it("never asks a person for an app, a client ID or a secret (owner's rule)", () => {
    const screen = readFileSync(new URL("../src/CloudConnections.tsx", import.meta.url), "utf8");
    // The screen has buttons only: there is no field in it where anything could be typed or pasted.
    expect(screen).not.toMatch(/<input|<textarea/);
  });
});
