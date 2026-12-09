/**
 * What an agent's object needs of the container its agent runs in: start it, reach the program that holds it and
 * the runner inside, and stop it. On Cloudflare this is the object's own container (`CloudflareBox`); the tests
 * plug in a stand-in that runs in the same process, because Cloudflare's local runner has no containers.
 */
export interface AgentBox {
  /** Whether the container is running now. */
  readonly running: boolean;
  /** Start the container at a size, from the shared image or from a snapshot of an earlier disk. */
  start(options: BoxStart): Promise<void>;
  /** A call to the program that holds the container, on its own port. */
  call(path: string, init?: RequestInit): Promise<Response>;
  /** Open a WebSocket to the runner, which listens inside the container on this port. */
  openRunner(port: number): Promise<WebSocket>;
  /**
   * Open a command line in the container, as a WebSocket speaking the daemon's terminal messages. With "claude",
   * Claude Code's own sign-in to a Claude subscription runs in it instead.
   */
  openTerminal(cols: number, rows: number, program?: "claude"): Promise<WebSocket>;
  /** Stop the container at once. What was not saved is lost. */
  destroy(): Promise<void>;
  /** Send a signal to the program that holds the container, such as Cloudflare's warning before a stop. */
  signal(signal: number): void;
  /** Resolves or rejects when the container ends, for whatever reason. */
  ended(): Promise<{ exitCode: number | null; error: string | null }>;
  /** A snapshot of the whole disk, where this box can take one; null otherwise. */
  snapshot(name: string): Promise<{ id: string } | null>;
  /**
   * The key that the program holding the container asks for on every call, given to it at start as
   * `CATERVAS_BOX_KEY`. The object makes a new one for each start and keeps it, so that it can give it here again
   * after the object itself restarts.
   */
  useKey(key: string | null): void;
}

/** The header that carries the box key on each call to the program that holds the container. */
export const BOX_KEY_HEADER = "x-catervas-box-key";
/** The setting that gives the program holding the container its key at start. */
export const BOX_KEY_ENV = "CATERVAS_BOX_KEY";

/**
 * The sizes of an agent's container, smallest first, as the hosting plan steps an agent up through them. A new agent
 * starts at "small" (owner, 5 December 2026), which a memory test on staging found enough for everyday work, and
 * moves up to standard-1 after a program inside runs out of memory. The others are Cloudflare's own sizes.
 */
export const SIZES = ["small", "standard-1", "standard-2", "standard-3", "standard-4"] as const;
export type BoxSize = (typeof SIZES)[number];

/**
 * The size an agent starts at, and the least it runs at. Since 9 December 2026 (owner) this is standard-1, half a
 * processor and 4 GiB, one above "small": on production an agent's tests filled the 1 GiB of "small" and froze it. An
 * agent kept at "small" runs at standard-1 from its next wake.
 */
export const START_SIZE: BoxSize = "standard-1";

/**
 * What Cloudflare is given for each size. "small" has the memory and processor of Cloudflare's "basic" size, 1 GiB
 * and a quarter processor, which a container of an object cannot be given by that name, and keeps standard-1's 8 GB
 * of disk, so that the image and a project still fit.
 */
export function instanceOf(size: BoxSize): string | { vcpu: number; memoryMib: number; diskMb: number } {
  return size === "small" ? { vcpu: 0.25, memoryMib: 1024, diskMb: 8000 } : size;
}

/** The largest size an agent reaches by itself where the deployment names none. */
export const AUTO_SIZE_CAP: BoxSize = "standard-2";

/** The size after this one, or null at the largest or past the deployment's cap (`AGENT_SIZE_CAP`). */
export function cappedNextSize(size: BoxSize, cap: string | undefined): BoxSize | null {
  const next = nextSize(size);
  const most = SIZES.includes(cap as BoxSize) ? (cap as BoxSize) : AUTO_SIZE_CAP;
  return next && SIZES.indexOf(next) <= SIZES.indexOf(most) ? next : null;
}

/** The size after this one, or null at the largest. */
export function nextSize(size: BoxSize): BoxSize | null {
  return SIZES[SIZES.indexOf(size) + 1] ?? null;
}

export interface BoxStart {
  size: BoxSize;
  env: Record<string, string>;
  labels: Record<string, string>;
  /** A snapshot of an earlier disk to start from, in place of the shared image. */
  snapshot?: { id: string } | null;
  /** False to give the container no internet, but for the addresses handed to code outside it. */
  internet?: boolean;
}

/** An agent's own container on Cloudflare: `ctx.container` of its object, in the "durable_object" mode. */
export class CloudflareBox implements AgentBox {
  private watch: Promise<{ exitCode: number | null; error: string | null }> | null = null;
  private key: string | null = null;

  constructor(
    private readonly container: Container,
    /** The name of the shared image among the container's images. */
    private readonly image = "base",
  ) {}

  get running(): boolean {
    return this.container.running;
  }

  async start(options: BoxStart): Promise<void> {
    if (this.container.running) return;
    const common = { instance: instanceOf(options.size) as never, enableInternet: options.internet ?? true, env: options.env, labels: options.labels };
    if (options.snapshot) this.container.start({ ...common, containerSnapshot: { id: options.snapshot.id } });
    else {
      const image = this.container.images[this.image] ?? Object.values(this.container.images)[0];
      if (!image) throw new Error("This deployment gives its agents' containers no image.");
      this.container.start({ ...common, image });
    }
    this.watch = null;
  }

  useKey(key: string | null): void {
    this.key = key;
  }

  /** The headers of a call, with the box key added. */
  private keyed(headers?: HeadersInit): Headers {
    const all = new Headers(headers);
    if (this.key) all.set(BOX_KEY_HEADER, this.key);
    return all;
  }

  call(path: string, init?: RequestInit): Promise<Response> {
    return this.container.getTcpPort(8080).fetch(`http://box${path}`, { ...init, headers: this.keyed(init?.headers) });
  }

  async openRunner(port: number): Promise<WebSocket> {
    const answer = await this.container.getTcpPort(port).fetch("http://runner/", { headers: { Upgrade: "websocket" } });
    if (!answer.webSocket) throw new Error(`The agent's runner did not take a WebSocket (it answered ${answer.status}).`);
    return answer.webSocket;
  }

  async openTerminal(cols: number, rows: number, program?: "claude"): Promise<WebSocket> {
    const answer = await this.container.getTcpPort(8080).fetch(`http://box/terminal?cols=${cols}&rows=${rows}${program ? `&program=${program}` : ""}`, { headers: this.keyed({ Upgrade: "websocket" }) });
    if (!answer.webSocket) throw new Error(`The agent's container did not open a terminal (it answered ${answer.status}).`);
    return answer.webSocket;
  }

  async destroy(): Promise<void> {
    if (this.container.running) await this.container.destroy();
  }

  signal(signal: number): void {
    this.container.signal(signal);
  }

  ended(): Promise<{ exitCode: number | null; error: string | null }> {
    this.watch ??= this.container.monitor().then(
      () => ({ exitCode: 0, error: null }),
      (error: { exitCode?: number; message?: string }) => ({ exitCode: error?.exitCode ?? null, error: String(error?.message ?? error) }),
    );
    return this.watch;
  }

  async snapshot(name: string): Promise<{ id: string } | null> {
    const taken = await this.container.snapshotContainer({ name });
    return { id: taken.id };
  }
}
