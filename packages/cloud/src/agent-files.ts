import { WorkerEntrypoint } from "cloudflare:workers";

/** The kinds of save, as the program in the container names them. */
export type SaveKind = "home" | "project-light" | "project-full";
const KINDS: SaveKind[] = ["home", "project-light", "project-full"];

/** A save's name: its kind and when it was made, as `project-light-1795192473386`. */
const NAME = /^(home|project-light|project-full)-(\d{10,16})$/;
/** R2 needs every part of a multipart upload but the last to be the same size. */
const PART_BYTES = 16 * 1024 * 1024;

export interface SaveEntry {
  name: string;
  kind: SaveKind;
  /** When the container says it made the save, from the save's name. */
  at: number;
  /** When R2 received the save. Saves are ordered by this, which the container cannot choose. */
  uploaded: number;
  bytes: number;
}

/**
 * How far from Catervas's own clock the time in a new save's name may be. The container names each save with its
 * own clock; a name far in the future was the way to plant a save that came back after every restart (gap 5 of the
 * cloud audit).
 */
export const SAVE_CLOCK_SLACK_MS = 10 * 60 * 1000;

/** What the files code outside each container is given, by the agent's object that hands it the calls. */
export interface AgentFilesProps {
  agentId: string;
  /**
   * The conversation whose own container sends the saves, where each conversation has a container of its own
   * (`CHAT_CONTAINERS`). Its saves are kept apart from the agent's, under `agents/<agent id>/chats/<conversation>/`.
   */
  sessionId?: string;
}

/**
 * An agent's saved files in R2: each save is one compressed file, whole, under `agents/<agent id>/saves/`. The
 * last few of each kind are kept, and older ones deleted.
 */
export class AgentSaves {
  private readonly prefix: string;

  constructor(
    private readonly bucket: R2Bucket,
    agentId: string,
    /** A conversation with a container of its own keeps its saves apart, under the agent's folder. */
    sessionId?: string,
  ) {
    this.prefix = sessionId ? `agents/${agentId}/chats/${sessionId}/saves/` : `agents/${agentId}/saves/`;
  }

  key(name: string): string {
    if (!NAME.test(name)) throw new Error(`"${name}" is not the name of a save.`);
    return `${this.prefix}${name}.tar.zst`;
  }

  /** Every save kept, newest first. */
  async list(): Promise<SaveEntry[]> {
    const found: SaveEntry[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.bucket.list({ prefix: this.prefix, ...(cursor && { cursor }) });
      for (const object of page.objects) {
        const name = object.key.slice(object.key.lastIndexOf("/") + 1).replace(/\.tar\.zst$/, "");
        const match = NAME.exec(name);
        if (match) found.push({ name, kind: match[1] as SaveKind, at: Number(match[2]), uploaded: object.uploaded.getTime(), bytes: object.size });
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    // Newest first by when R2 received each save, which the container cannot set, then by the name's time.
    return found.sort((a, b) => b.uploaded - a.uploaded || b.at - a.at);
  }

  /**
   * The saves to bring back on waking, in order: the newest home folder; the newest whole project, and after it
   * the newest lighter one if that was made later, since it holds the newer files but not what can be rebuilt.
   */
  async toRestore(): Promise<string[]> {
    const saves = await this.list();
    const newest = (kind: SaveKind) => saves.find((save) => save.kind === kind);
    const home = newest("home");
    const full = newest("project-full");
    const light = newest("project-light");
    return [
      ...(home ? [home.name] : []),
      ...(full ? [full.name] : []),
      ...(light && (!full || light.uploaded > full.uploaded || (light.uploaded === full.uploaded && light.at > full.at)) ? [light.name] : []),
    ];
  }

  /** Keep the newest `keep` saves of each kind and delete the rest. */
  async prune(keep: number): Promise<number> {
    const saves = await this.list();
    const old = KINDS.flatMap((kind) => saves.filter((save) => save.kind === kind).slice(keep));
    if (old.length > 0) await this.bucket.delete(old.map((save) => this.key(save.name)));
    return old.length;
  }

  /** Delete every save, when the agent is deleted. */
  async forget(): Promise<void> {
    const saves = await this.list();
    for (let at = 0; at < saves.length; at += 1000) await this.bucket.delete(saves.slice(at, at + 1000).map((save) => this.key(save.name)));
  }

  /** Write a save from a stream, to R2 as it arrives, in parts of the same size; nothing is held whole. */
  async put(name: string, body: ReadableStream<Uint8Array>): Promise<{ bytes: number; parts: number }> {
    const upload = await this.bucket.createMultipartUpload(this.key(name));
    const parts: R2UploadedPart[] = [];
    let buffer = new Uint8Array(PART_BYTES);
    let filled = 0;
    let total = 0;
    const flush = async () => {
      parts.push(await upload.uploadPart(parts.length + 1, buffer.slice(0, filled)));
      filled = 0;
    };
    try {
      const reader = body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        let at = 0;
        while (at < value.length) {
          const take = Math.min(PART_BYTES - filled, value.length - at);
          buffer.set(value.subarray(at, at + take), filled);
          filled += take;
          at += take;
          if (filled === PART_BYTES) await flush();
        }
      }
      if (filled > 0 || parts.length === 0) await flush();
      await upload.complete(parts);
      buffer = new Uint8Array(0);
      return { bytes: total, parts: parts.length };
    } catch (error) {
      await upload.abort().catch(() => undefined);
      throw error;
    }
  }

  async get(name: string): Promise<R2ObjectBody | null> {
    return this.bucket.get(this.key(name));
  }
}

/**
 * The code outside an agent's container that its saves go through, at the address `files.internal`: a save is
 * written to R2 as it arrives and is never written to the container's disk. The agent's object hands the
 * container's calls to this address here, naming the agent, so that a container reaches only its own saves.
 *
 * A deployment exports this class from its Worker's main module under this name.
 */
export class AgentFiles extends WorkerEntrypoint<{ FILES: R2Bucket }, AgentFilesProps> {
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const match = /^\/save\/([a-z-]+-\d+)$/.exec(url.pathname);
    if (!match) return new Response("There is nothing at this address.", { status: 404 });
    const saves = new AgentSaves(this.env.FILES, this.ctx.props.agentId, this.ctx.props.sessionId);
    const name = match[1]!;
    try {
      if (request.method === "GET") {
        const found = await saves.get(name);
        return found ? new Response(found.body, { headers: { "content-length": String(found.size) } }) : new Response("There is no such save.", { status: 404 });
      }
      if (request.method !== "PUT" || !request.body) return new Response("A save is sent with PUT.", { status: 400 });
      const at = Number(/(\d+)$/.exec(name)?.[1]);
      if (!(Math.abs(at - Date.now()) <= SAVE_CLOCK_SLACK_MS)) return new Response("A save's name must hold the time it was made.", { status: 400 });
      return Response.json({ name, ...(await saves.put(name, request.body)) });
    } catch (error) {
      return new Response((error as Error).message, { status: 500 });
    }
  }
}
