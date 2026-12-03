import type { DaemonFrame, RunnerFrame, RunnerRequest, StoredEvent } from "@catervas/core";

const CONNECT_TIMEOUT_MS = 10_000;
const REQUEST_TIMEOUT_MS = 60_000;

/** A request that reached the harness, which refused it, as the daemon's `RequestRefused`. */
export class RunnerRefused extends Error {}

/**
 * The agent object's end of the link to the runner in its container: the same frames as the daemon's
 * `RunnerClient`, over a WebSocket that the object holds itself. Because the object accepts the socket, each
 * frame that passes through it is the object's own activity, which is what keeps a container awake.
 */
export class RunnerLink {
  private nextId = 1;
  private closed = false;
  private readonly pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();

  private constructor(
    private readonly socket: WebSocket,
    private readonly onEvent: (event: StoredEvent) => void,
    private readonly onGone: () => void,
  ) {}

  /**
   * Connect over a socket already opened to the runner, present the secret, and ask for every event after
   * `after`. Events start arriving once this resolves.
   */
  static connect(
    socket: WebSocket,
    token: string,
    after: number,
    handlers: { event: (event: StoredEvent) => void; gone: () => void },
  ): Promise<RunnerLink> {
    const link = new RunnerLink(socket, handlers.event, handlers.gone);
    return new Promise((resolve, reject) => {
      let greeted = false;
      const timer = setTimeout(() => {
        if (greeted) return;
        link.close();
        reject(new Error("The agent's runner did not answer."));
      }, CONNECT_TIMEOUT_MS);
      socket.accept();
      socket.addEventListener("message", (message) => {
        if (typeof message.data !== "string") return;
        let frame: RunnerFrame;
        try {
          frame = JSON.parse(message.data) as RunnerFrame;
        } catch {
          return;
        }
        if (frame.t === "hello") {
          if (greeted) return;
          greeted = true;
          clearTimeout(timer);
          link.send({ t: "attach", after });
          resolve(link);
          return;
        }
        link.take(frame);
      });
      socket.addEventListener("close", () => {
        if (!greeted) {
          clearTimeout(timer);
          reject(new Error("The agent's runner closed the connection."));
        }
        link.gone();
      });
      socket.addEventListener("error", () => link.gone());
      link.send({ t: "auth", token });
    });
  }

  get isClosed(): boolean {
    return this.closed;
  }

  request<M extends RunnerRequest["method"]>(
    method: M,
    params: Extract<RunnerRequest, { method: M }>["params"],
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<any> {
    if (this.closed) return Promise.reject(new Error("The agent is not running."));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("The agent took too long to answer."));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.send({ t: "req", id, method, params } as DaemonFrame);
    });
  }

  /** Tell the runner which events are kept, so that it can forget them. */
  ack(seq: number): void {
    this.send({ t: "ack", seq });
  }

  close(): void {
    try {
      this.socket.close(1000, "Closed by the agent's object.");
    } catch {
      // Already closed.
    }
    this.gone();
  }

  private send(frame: DaemonFrame): void {
    try {
      this.socket.send(JSON.stringify(frame));
    } catch {
      this.gone();
    }
  }

  private take(frame: RunnerFrame): void {
    if (frame.t === "event") {
      const { t: _t, ...stored } = frame;
      this.onEvent(stored);
    } else if (frame.t === "res") {
      const waiting = this.pending.get(frame.id);
      if (!waiting) return;
      this.pending.delete(frame.id);
      clearTimeout(waiting.timer);
      if (frame.ok) waiting.resolve(frame.result);
      else waiting.reject(frame.refused ? new RunnerRefused(frame.error) : new Error(frame.error));
    }
  }

  private gone(): void {
    if (this.closed) return;
    this.closed = true;
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(new Error("The agent stopped."));
    }
    this.pending.clear();
    this.onGone();
  }
}
