import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeAgentPath } from "@catervas/adapters";
import type { AgentView } from "../src/index.js";
import { Client, boot, tempHome } from "./helpers.js";

/**
 * Sign-ins that Catervas offers itself in place of the harness's own list (HarnessAdapter.signIns), as Goose's
 * ChatGPT and OpenRouter sign-ins (owner, 5 December 2026). A stand-in harness plays Goose, and a stand-in site
 * plays OpenRouter, so the tests need no account.
 */
let home: string;
let client: Client;
let openRouter: http.Server;
let signInPort: number;
const challenges: string[] = [];
const originalPath = process.env.PATH;
const KEY = "sk-or-v1-stand-in-key-0000abcd";

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as net.AddressInfo).port;
      server.close(() => resolve(port));
    });
  });

const ask = async (agentId: string, text: string) => client.ask(agentId, (await client.newSession(agentId)).id, text);
const signer = () => client.createAgent({ harness: { id: "signer" } });

beforeAll(async () => {
  home = tempHome();
  // OpenRouter's stand-in: it gives a key for the code "good-code", and only for the secret behind a challenge it saw.
  openRouter = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      if (request.method !== "POST" || request.url !== "/api/v1/auth/keys") return void response.writeHead(404).end();
      const { code, code_verifier: verifier } = JSON.parse(body) as { code: string; code_verifier: string };
      const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
      if (code !== "good-code" || !challenges.includes(challenge)) return void response.writeHead(403).end("{}");
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ key: KEY }));
    });
  });
  await new Promise<void>((resolve) => openRouter.listen(0, "127.0.0.1", resolve));
  signInPort = await freePort();

  const bin = path.join(home, "host-bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(
    path.join(bin, "sign-harness"),
    `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "sign-harness 1.0.0"; exit 0; fi\nexec "${process.execPath}" "${fakeAgentPath}"\n`,
    { mode: 0o755 },
  );
  process.env.PATH = `${bin}${path.delimiter}${originalPath}`;
  fs.mkdirSync(path.join(home, "manifests"), { recursive: true });
  fs.writeFileSync(
    path.join(home, "manifests", "signer.json"),
    JSON.stringify({
      id: "signer",
      displayName: "Signer",
      binaries: ["sign-harness"],
      launch: { kind: "binary", args: [] },
      keyEnv: "SIGNER_ROUTER_KEY",
      keyExtraEnv: { SIGNER_SERVICE: "router" },
      signIns: [
        {
          id: "chat",
          name: "Chat",
          description: "A plan the harness signs in to itself.",
          via: "harness",
          request: { method: "_fake/sign-in", params: {} },
          pageOrigin: "https://signin.example.com",
          signedInFile: "{{profile}}/.fake/signed-in.json",
          env: { SIGNER_SERVICE: "chat" },
          port: signInPort,
        },
        { id: "openrouter", name: "OpenRouter", description: "An OpenRouter account.", via: "openrouter" },
      ],
    }),
  );
  client = await boot(home, undefined, { openRouterSite: `http://127.0.0.1:${(openRouter.address() as net.AddressInfo).port}` });
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  openRouter.close();
  process.env.PATH = originalPath;
  fs.rmSync(home, { recursive: true, force: true });
});

describe("sign-ins of Catervas's own", () => {
  it("offers them in place of the harness's own list, even while the agent is stopped", async () => {
    const agent = await client.createAgent({ harness: { id: "signer" }, start: false });
    expect(agent.account.methods).toEqual([
      { id: "chat", name: "Chat", description: "A plan the harness signs in to itself.", via: "harness" },
      { id: "openrouter", name: "OpenRouter", description: "An OpenRouter account.", via: "openrouter" },
    ]);
    expect(agent.account.signingIn).toBeNull();
    expect(agent.account.signedIn).toBeNull();
    await client.call("DELETE", `/api/agents/${agent.id}`);
  });

  it("signs in to OpenRouter, saves the key as an account and gives it to the agent, with its service", async () => {
    const agent = await signer();
    const { url } = await client.call<{ url: string }>("POST", `/api/agents/${agent.id}/harness/openrouter`);
    const page = new URL(url);
    expect(page.pathname).toBe("/auth");
    expect(page.searchParams.get("code_challenge_method")).toBe("S256");
    challenges.push(page.searchParams.get("code_challenge")!);
    const back = new URL(page.searchParams.get("callback_url")!);
    expect(back.origin + back.pathname).toBe(`${client.daemon.url}/api/openrouter/callback`);

    // The browser comes back with no cookie and no token, as from another site.
    back.searchParams.set("code", "good-code");
    const answer = await fetch(back);
    expect(answer.status).toBe(200);
    const html = await answer.text();
    expect(html).toContain("Connected");
    expect(html).not.toContain(KEY);

    const after = await client.waitForAgent(agent.id, (each) => each.account.saved !== null && each.state === "running");
    expect(after.account.saved?.label).toBe("OpenRouter account ending abcd");
    expect(await ask(agent.id, "env SIGNER_ROUTER_KEY")).toBe(KEY);
    expect(await ask(agent.id, "env SIGNER_SERVICE")).toBe("router");

    // The same return address is good once only.
    expect(await (await fetch(back)).text()).toContain("expired or was already used");
    await client.call("DELETE", `/api/agents/${agent.id}`);
  });

  it("refuses a code that comes back with no sign-in started for it", async () => {
    const answer = await fetch(`${client.daemon.url}/api/openrouter/callback?state=made-up&code=good-code`);
    expect(await answer.text()).toContain("expired or was already used");
  });

  it("lets the harness run its own sign-in, shows only its page, then uses it after a fresh start", async () => {
    const agent = await signer();
    const pagesSeen = new Set<string>();
    const signingIn = client.call<AgentView>("POST", `/api/agents/${agent.id}/harness/sign-in`, { methodId: "chat" });
    await client.waitForAgent(agent.id, (each) => {
      if (each.account.signingIn?.page) pagesSeen.add(each.account.signingIn.page);
      return each.account.signingIn?.page !== undefined && each.account.signingIn.page !== null;
    });
    await signingIn;
    // The page elsewhere that the harness also opened is never shown.
    expect([...pagesSeen]).toEqual(["https://signin.example.com/authorize?state=fake"]);
    const after = await client.waitForAgent(agent.id, (each) => each.account.signedIn !== null && each.state === "running");
    expect(after.account.signedIn).toEqual({ id: "chat", name: "Chat" });
    expect(after.account.signingIn).toBeNull();
    expect(await ask(agent.id, "env SIGNER_SERVICE")).toBe("chat");

    const out = await client.call<AgentView>("DELETE", `/api/agents/${agent.id}/harness/sign-in/chat`);
    expect(out.account.signedIn).toBeNull();
    await client.call("DELETE", `/api/agents/${agent.id}`);
  });

  it("says plainly when another program holds the port the sign-in needs", async () => {
    const agent = await signer();
    const holder = net.createServer();
    await new Promise<void>((resolve) => holder.listen(signInPort, "127.0.0.1", resolve));
    try {
      await expect(
        client.call("POST", `/api/agents/${agent.id}/harness/sign-in`, { methodId: "chat" }),
      ).rejects.toThrow(`Another program on this computer uses port ${signInPort}`);
    } finally {
      holder.close();
    }
    await client.call("DELETE", `/api/agents/${agent.id}`);
  });
});
