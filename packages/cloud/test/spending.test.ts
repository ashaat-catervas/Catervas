import { env, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { STAND_IN_HEADER } from "../../daemon/src/sockets.js";
import { costOf, dollars, parsePriceTable, priceOf } from "../src/spending.js";
import { ObjectVault } from "../src/vault.js";
import { TEST_PRICES } from "./worker.js";

const worker = (exports as unknown as { default: Fetcher }).default;

async function call(who: string, method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
  const response = await worker.fetch(`https://catervas.test${path}`, {
    method,
    headers: { [STAND_IN_HEADER]: who, ...(body !== undefined && { "content-type": "application/json" }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text === "" ? undefined : JSON.parse(text) };
}

let made = 0;
/** A workspace Ada owns, with Bo as a Member and one agent the workspace's object knows of. */
async function workspace() {
  const id = (await call("ada", "POST", "/api/groups", { name: `Spending ${++made}` })).body.id as string;
  expect((await call("ada", "POST", `/api/groups/${id}/invitations`, { email: "bo@example.com", role: "member" })).status).toBe(201);
  await call("bo", "GET", "/api/me");
  const stub = env.WORKSPACES.get(env.WORKSPACES.idFromName(id));
  await stub.agentChanged("ag_one", { id: "ag_one", name: "One", state: "running", asleep: false, busy: [], asking: false, harness: { id: "claude-code" } });
  return { id, stub };
}

const KEY = "sk-ant-api03-a-made-up-key-for-the-tests-only-0000000000";

describe("the price table", () => {
  it("prices a model by its name or the start of it, and an unknown model at the highest price", () => {
    expect(priceOf(TEST_PRICES, "model-small")).toEqual(TEST_PRICES["model-small"]);
    expect(priceOf(TEST_PRICES, "model-small-20261101")).toEqual(TEST_PRICES["model-small"]);
    expect(priceOf(TEST_PRICES, "model-unknown")).toEqual({ input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1 });
    expect(priceOf({}, "model-small")).toBeNull();
    // A million input tokens of the small model cost a dollar, which is a million millionths.
    expect(costOf(TEST_PRICES, { model: "model-small", input: 1_000_000, output: 0, cacheWrite: 0, cacheRead: 0 })).toBe(1_000_000);
    expect(costOf(TEST_PRICES, { model: "model-large", input: 100, output: 10, cacheWrite: 0, cacheRead: 1000 })).toBe(1000 + 500 + 1000);
    // A small amount is written finely enough to tell four fifths from the whole.
    expect([dollars(800_000), dollars(243_769), dollars(237_500)]).toEqual(["$0.80", "$0.2438", "$0.2375"]);
  });

  it("reads a deployment's table, and says plainly what is wrong with a bad one", () => {
    expect(parsePriceTable(JSON.stringify(TEST_PRICES))).toEqual(TEST_PRICES);
    expect(parsePriceTable("")).toEqual({});
    expect(() => parsePriceTable('{"m": {"input": 1}}')).toThrow(/needs a number for output/);
  });
});

describe("the vault", () => {
  it("keeps a value sealed, opens it only under its own name, and only with the deployment's key", async () => {
    const id = env.HOST_TEST.idFromName("vault");
    await runInDurableObject(env.HOST_TEST.get(id), async (_object, state) => {
      const vault = new ObjectVault(state.storage.kv, () => env.VAULT_KEY);
      await vault.set("model-key", KEY, "ada");
      // What is stored is not the value.
      expect(JSON.stringify([...state.storage.kv.list()])).not.toContain("made-up-key");
      expect(await vault.get("model-key")).toBe(KEY);
      expect(vault.entry("model-key")).toMatchObject({ savedBy: "ada" });
      // Copied to another name, it does not open.
      state.storage.kv.put("vault.other", state.storage.kv.get("vault.model-key"));
      expect(await vault.get("other")).toBeUndefined();
      // Another key does not open it either.
      const other = new ObjectVault(state.storage.kv, () => btoa(String.fromCharCode(...new Uint8Array(32).fill(7))));
      expect(await other.get("model-key")).toBeUndefined();
      // With no key, nothing is kept.
      await expect(new ObjectVault(state.storage.kv, () => undefined).set("x", "y", null)).rejects.toThrow(/no vault key/);
    });
  });
});

describe("the workspace's model key", () => {
  it("is saved by an Owner, never given back, and given only to the workspace's own agents", async () => {
    const { id, stub } = await workspace();
    expect((await call("ada", "GET", `/api/groups/${id}/model-key`)).body).toEqual({ saved: false, tokensOffered: true });
    expect((await call("bo", "PUT", `/api/groups/${id}/model-key`, { key: KEY })).status).toBe(403);
    expect((await call("ada", "PUT", `/api/groups/${id}/model-key`, { key: "short" })).status).toBe(400);
    const saved = await call("ada", "PUT", `/api/groups/${id}/model-key`, { key: KEY });
    expect(saved.status).toBe(200);
    expect(JSON.stringify(saved.body)).not.toContain("made-up-key");
    const seen = await call("bo", "GET", `/api/groups/${id}/model-key`);
    expect(seen.body).toMatchObject({ saved: true, savedBy: "ada" });
    expect(JSON.stringify(seen.body)).not.toContain("made-up-key");
    // Only code outside the containers asks for it, and only for an agent of this workspace.
    expect(await stub.modelKeyFor("ag_one")).toBe(KEY);
    expect(await stub.modelKeyFor("ag_stranger")).toBeNull();
    expect((await call("ada", "DELETE", `/api/groups/${id}/model-key`)).body).toEqual({ saved: false, tokensOffered: true });
    expect(await stub.modelKeyFor("ag_one")).toBeNull();
  });
});

/** Whether the workspace's notices are held back. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const held = (stub: any, id: string): Promise<boolean> =>
  runInDurableObject(stub, async (object: unknown) => (object as { workspace: { notices: { held(id: string): boolean } } }).workspace.notices.held(id));

describe("the spending limit", () => {
  it("counts each call in money, tells each Owner at four fifths, and refuses calls at the limit", async () => {
    const { id, stub } = await workspace();
    expect((await call("bo", "PUT", `/api/groups/${id}/spending`, { limitUsd: 1 })).status).toBe(403);
    expect((await call("ada", "PUT", `/api/groups/${id}/spending`, { limitUsd: -1 })).status).toBe(400);
    expect((await call("ada", "PUT", `/api/groups/${id}/spending`, { limitUsd: 1 })).body).toMatchObject({ limitUsd: 1, usedUsd: 0, reached: false, priced: true });
    expect(await stub.mayCallModel("ag_one")).toEqual({ allowed: true });
    expect((await stub.mayCallModel("ag_stranger")).allowed).toBe(false);

    // 700,000 input tokens of the small model: 70 cents, under four fifths.
    await stub.countModelUse("ag_one", { model: "model-small", input: 700_000, output: 0, cacheWrite: 0, cacheRead: 0 });
    expect((await call("ada", "GET", "/api/notices")).body).toEqual([]);
    // 20,000 output tokens more: 80 cents in all, which is four fifths.
    await stub.countModelUse("ag_one", { model: "model-small", input: 0, output: 20_000, cacheWrite: 0, cacheRead: 0 });
    const warned = (await call("ada", "GET", "/api/notices")).body;
    expect(warned).toHaveLength(1);
    expect(warned[0]).toMatchObject({ kind: "spending.warning", groupId: id });
    expect(warned[0].text).toContain("$0.80 of its $1.00");
    // A Member is not told; the warning is not given twice.
    expect((await call("bo", "GET", "/api/notices")).body).toEqual([]);
    await stub.countModelUse("ag_one", { model: "model-small", input: 10_000, output: 0, cacheWrite: 0, cacheRead: 0 });
    expect((await call("ada", "GET", "/api/notices")).body).toHaveLength(1);
    expect(await stub.mayCallModel("ag_one")).toEqual({ allowed: true });

    // A model the table does not know is counted at the highest price: 20,000 input tokens at $10 a million.
    await stub.countModelUse("ag_one", { model: "model-new", input: 20_000, output: 0, cacheWrite: 0, cacheRead: 0 });
    const spending = (await call("bo", "GET", `/api/groups/${id}/spending`)).body;
    expect(spending).toMatchObject({ reached: true, calls: 4 });
    expect(spending.usedUsd).toBeCloseTo(1.01);
    const refused = await stub.mayCallModel("ag_one");
    expect(refused.allowed).toBe(false);
    expect(refused.allowed === false && refused.reason).toContain("spending limit for the month");
    const notices = (await call("ada", "GET", "/api/notices")).body;
    expect(notices.map((notice: { kind: string }) => notice.kind)).toEqual(["spending.reached", "spending.warning"]);
    expect(notices[0].text).toContain("refuses the agents' calls to the model");
    // What Catervas would tell the agent about cards and the goal is held back too, so that it wakes no agent.
    expect(await held(stub, id)).toBe(true);

    // Raising the limit lets calls through again, and what was held back.
    await call("ada", "PUT", `/api/groups/${id}/spending`, { limitUsd: 5 });
    expect(await stub.mayCallModel("ag_one")).toEqual({ allowed: true });
    expect(await held(stub, id)).toBe(false);
    // A notice read is taken out of the Inbox.
    expect((await call("ada", "DELETE", `/api/groups/${id}/notices/${notices[0].id}`)).status).toBe(204);
    expect((await call("ada", "GET", "/api/notices")).body).toHaveLength(1);
  });

  it("starts each month afresh", async () => {
    const { id, stub } = await workspace();
    await call("ada", "PUT", `/api/groups/${id}/spending`, { limitUsd: 0.01 });
    await stub.countModelUse("ag_one", { model: "model-small", input: 20_000, output: 0, cacheWrite: 0, cacheRead: 0 });
    expect((await stub.mayCallModel("ag_one")).allowed).toBe(false);
    await runInDurableObject(stub, async (_object, state) => {
      const kept = state.storage.kv.get<{ month: string }>("catervas.spending")!;
      state.storage.kv.put("catervas.spending", { ...kept, month: "2000-01" });
    });
    expect(await held(stub, id)).toBe(true);
    expect(await stub.mayCallModel("ag_one")).toEqual({ allowed: true });
    expect((await call("ada", "GET", `/api/groups/${id}/spending`)).body).toMatchObject({ usedUsd: 0, limitUsd: 0.01, reached: false });
    expect(await held(stub, id)).toBe(false);
  });
});
