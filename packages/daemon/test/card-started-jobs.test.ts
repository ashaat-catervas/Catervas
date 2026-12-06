import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDaemon, type GroupView, type JobRunView } from "../src/index.js";
import { Client, sleep, tempHome } from "./helpers.js";

/*
 * Card kcard_716c18fa97: a job can wake each time a card lands in a column of its workspace's board, instead of on a
 * schedule. The run's first message names the card.
 */
let client: Client;

beforeAll(async () => {
  client = new Client(await startDaemon({ home: tempHome(), port: 0 }));
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
});

async function until<T>(check: () => Promise<T | null | undefined | false>, ms = 15_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error("timed out");
    await sleep(50);
  }
}

describe("a job that wakes when a card lands in a column", () => {
  it("runs for a card a person makes in or moves to the column, names the card, and not for a card in another column", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "Triage" });
    const ada = await client.createAgent({ name: "Ada", groupId: group.id, approvals: "auto-all" });
    const made = await client.call<{ id: string }>("POST", `/api/groups/${group.id}/jobs`, {
      name: "Triage new cards",
      card: { column: "To do" },
      runner: ada.id,
      steps: [{ key: "look", kind: "task", title: "Look", instructions: "Read the card and say what it needs.\nfake: done looked" }],
    });
    await client.call("PUT", `/api/jobs/${made.id}/switch`, { on: true });
    const runs = () => client.call<JobRunView[]>("GET", `/api/jobs/${made.id}/runs`);
    const board = await client.call<{ columns: { id: string; name: string }[] }>("GET", `/api/groups/${group.id}/kanban`);
    const column = (name: string) => board.columns.find((each) => each.name === name)!.id;

    // A card made in another column starts nothing.
    const elsewhere = await client.call<{ id: string }>("POST", `/api/groups/${group.id}/kanban/cards`, { title: "Already started", columnId: column("Doing") });
    await sleep(300);
    expect(await runs()).toEqual([]);

    // A card made in To do starts a run, which names the card.
    await client.call("POST", `/api/groups/${group.id}/kanban/cards`, { title: "Fix the login page", columnId: column("To do") });
    const first = await until(async () => (await runs()).find((run) => run.endedAt !== null));
    expect(first).toMatchObject({ trigger: "card", state: "done" });
    const events = await client.events(ada.id);
    const opening = events.find((stored) => stored.sessionId === first.sessionIds[0] && stored.event.type === "message.delta" && stored.event.role === "user");
    expect(opening?.event.type === "message.delta" && opening.event.text).toContain("Fix the login page");

    // A card moved into To do starts the next one.
    await client.call("POST", `/api/groups/${group.id}/kanban/cards/${elsewhere.id}/move`, { columnId: column("To do") });
    await until(async () => (await runs()).filter((run) => run.trigger === "card" && run.endedAt !== null).length === 2);
  });

  it("is refused without a schedule or a column, and with both", async () => {
    const group = await client.call<GroupView>("POST", "/api/groups", { name: "Rules" });
    const steps = [{ key: "a", kind: "task", instructions: "Do it." }];
    await expect(client.call("POST", `/api/groups/${group.id}/jobs`, { name: "Neither", steps })).rejects.toThrow(/Say when the job wakes up/);
    await expect(
      client.call("POST", `/api/groups/${group.id}/jobs`, { name: "Both", steps, card: { column: "To do" }, schedule: { days: "weekdays", time: "09:00" } }),
    ).rejects.toThrow(/one way only/);
  });
});
