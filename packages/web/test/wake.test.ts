import { describe, expect, it } from "vitest";
import type { AgentView } from "@catervas/daemon";
import { statusOf } from "../src/ui";
import { SLOW_WAKE_MS, asHostSaid, canWrite, isChanging, sleepNotice, wakeButtons, wakeWords, withWakes } from "../src/wake";
import { QUICK_MS, SLOW_MS, HIDDEN_MS, nextPoll, pollDelay, readAfter } from "../src/polling";

/** An agent as the cloud host answers, or as a computer's own Catervas does when `asleep` is left out. */
const agent = (over: Partial<AgentView>): AgentView =>
  ({ name: "Ada", state: "running", activity: "idle", error: null, ...over }) as AgentView;

describe("an agent that sleeps when idle, as in the cloud", () => {
  it("says asleep, waking up and going to sleep in plain words, never stopped", () => {
    expect(statusOf(agent({ state: "stopped", asleep: true })).label).toBe("Asleep");
    expect(statusOf(agent({ state: "starting", asleep: false })).label).toBe("Waking up");
    // The moment between a message arriving and the container starting is waking, not asleep.
    expect(statusOf(agent({ state: "stopped", asleep: true, waiting: 1 })).label).toBe("Waking up");
    expect(statusOf(agent({ state: "stopping", asleep: false })).label).toBe("Going to sleep");
    expect(statusOf(agent({ state: "running", asleep: false })).label).toBe("Ready");
    expect(statusOf(agent({ state: "error", asleep: false })).label).toBe("Stopped with a problem");
  });

  it("lets a message be written to a sleeping or waking agent, but not to one that failed", () => {
    expect(canWrite(agent({ state: "stopped", asleep: true }))).toBe(true);
    expect(canWrite(agent({ state: "starting", asleep: false }))).toBe(true);
    expect(canWrite(agent({ state: "error", asleep: false }))).toBe(false);
  });

  it("tells a person that a sleeping agent wakes with a message, and that a waking one is not an error", () => {
    expect(sleepNotice(agent({ state: "stopped", asleep: true }))).toMatch(/asleep.*wakes up/);
    expect(sleepNotice(agent({ state: "starting", asleep: false }))).toMatch(/waking up/);
    expect(sleepNotice(agent({ state: "running", asleep: false }))).toBeNull();
    expect(wakeButtons(agent({ asleep: true }))).toEqual({ wake: "Wake up", sleep: "Put to sleep" });
  });
});

describe("the buttons that wake an agent or put it to sleep", () => {
  it("wait while the agent is waking, including the moment a message has arrived and the container has not started", () => {
    expect(isChanging(agent({ state: "stopped", asleep: true, waiting: 1 }))).toBe(true);
    expect(isChanging(agent({ state: "starting", asleep: false }))).toBe(true);
    expect(isChanging(agent({ state: "stopped", asleep: true, waiting: 0 }))).toBe(false);
    // On a person's own computer a stopped agent with nothing waiting is not changing, as before.
    expect(isChanging(agent({ state: "stopped" }))).toBe(false);
  });
});

describe("an agent on a person's own computer", () => {
  it("looks and works as before: stopped is stopped, and a stopped agent takes no message", () => {
    expect(statusOf(agent({ state: "stopped" })).label).toBe("Stopped");
    expect(statusOf(agent({ state: "stopping" })).label).toBe("Stopping");
    expect(canWrite(agent({ state: "stopped" }))).toBe(false);
    expect(canWrite(agent({ state: "running" }))).toBe(true);
    expect(sleepNotice(agent({ state: "stopped" }))).toBeNull();
    expect(wakeButtons(agent({ state: "stopped" }))).toBeNull();
  });
});

describe("asking a host without a live connection again", () => {
  it("asks quickly while the open agent is waking or busy, and slowly when it is quiet or the page is hidden", () => {
    expect(pollDelay(agent({ state: "starting" }), false)).toBe(QUICK_MS);
    expect(pollDelay(agent({ activity: "busy" }), false)).toBe(QUICK_MS);
    expect(pollDelay(agent({ state: "stopped", waiting: 1 }), false)).toBe(QUICK_MS);
    expect(pollDelay(agent({ state: "stopped", waiting: 0 }), false)).toBe(SLOW_MS);
    expect(pollDelay(agent({}), false)).toBe(SLOW_MS);
    expect(pollDelay(agent({ activity: "busy" }), true)).toBe(HIDDEN_MS);
  });

  it("asks nothing while the workspaces' live connections are open and the open agent is quiet", () => {
    // The connections bring the agents' changes and the notices, so an idle tab makes no calls.
    expect(nextPoll(agent({}), false, true)).toBeNull();
    expect(nextPoll(agent({ state: "stopped", waiting: 0 }), true, true)).toBeNull();
    expect(nextPoll(undefined, false, true)).toBeNull();
    // While the open agent works, wakes or has something waiting, its chat is read quickly.
    expect(nextPoll(agent({ activity: "busy" }), false, true)).toBe(QUICK_MS);
    expect(nextPoll(agent({ state: "starting" }), false, true)).toBe(QUICK_MS);
    expect(nextPoll(agent({ state: "stopped", waiting: 1 }), false, true)).toBe(QUICK_MS);
    expect(nextPoll(agent({ activity: "busy" }), true, true)).toBe(HIDDEN_MS);
    // Without the connections, as before.
    expect(nextPoll(agent({}), false, false)).toBe(SLOW_MS);
  });

  it("asks nothing even while the open agent works, once its chat comes over its workspace's connection", () => {
    expect(nextPoll(agent({ activity: "busy" }), false, true, true)).toBeNull();
    expect(nextPoll(agent({ state: "starting" }), false, true, true)).toBeNull();
    // A connection that is down brings nothing, so the dashboard asks as before.
    expect(nextPoll(agent({ activity: "busy" }), false, false, true)).toBe(QUICK_MS);
  });

  it("reads events only when the host has newer ones than are held", () => {
    expect(readAfter({ lastEvent: 12 }, 10)).toBe(10);
    expect(readAfter({ lastEvent: 10 }, 10)).toBeNull();
    expect(readAfter({}, 0)).toBeNull();
  });
});

describe("a wake asked for in the cloud, shown from the press", () => {
  const sleeping = agent({ id: "a1", state: "stopped", asleep: true });
  const local = agent({ id: "l1", state: "stopped" });
  const pressed = { since: 1_000, failed: null };

  it("shows a sleeping agent as waking at once, and keeps what the host said underneath", () => {
    const { agents, wakes } = withWakes([sleeping], { a1: pressed });
    expect(statusOf(agents[0]!).label).toBe("Waking up");
    expect(isChanging(agents[0]!)).toBe(true);
    expect(asHostSaid(agents[0]!)).toBe(sleeping);
    expect(wakes.a1).toEqual(pressed);
    // Shown again, the waking is not built on top of itself.
    expect(asHostSaid(withWakes(agents, wakes).agents[0]!)).toBe(sleeping);
  });

  it("ends the wake once the host says the agent is running or stopped with a problem", () => {
    expect(withWakes([agent({ id: "a1", state: "running", asleep: false })], { a1: pressed }).wakes).toEqual({});
    expect(withWakes([agent({ id: "a1", state: "error", asleep: false })], { a1: pressed }).wakes).toEqual({});
  });

  it("keeps showing a wake that began from a problem until the agent runs", () => {
    const broken = agent({ id: "a1", state: "error", asleep: false });
    const { agents, wakes } = withWakes([broken], { a1: { since: 1_000, failed: null, fromProblem: true } });
    expect(statusOf(agents[0]!).label).toBe("Waking up");
    expect(wakes.a1).toBeDefined();
  });

  it("gives the Wake up button back when waking failed", () => {
    const { agents } = withWakes([sleeping], { a1: { since: 1_000, failed: "The cloud did not answer" } });
    expect(isChanging(agents[0]!)).toBe(false);
  });

  it("never changes an agent on the person's own computer", () => {
    expect(withWakes([local], { l1: pressed }).agents[0]).toBe(local);
  });

  it("says the cloud is starting, then that it is slow, then what failed and what to do", () => {
    expect(wakeWords("Ada", pressed, 2_000)).toEqual({ kind: "waking", text: "Starting Ada in the cloud. This takes a few seconds." });
    expect(wakeWords("Ada", pressed, 1_000 + SLOW_WAKE_MS).kind).toBe("slow");
    expect(wakeWords("Ada", pressed, 1_000 + SLOW_WAKE_MS).text).toMatch(/taking longer than usual/);
    expect(wakeWords("Ada", { since: 1_000, failed: "The cloud did not answer" }, 2_000).text).toBe(
      "Ada could not be started in the cloud. The cloud did not answer. Press Wake up to try again.",
    );
  });
});
