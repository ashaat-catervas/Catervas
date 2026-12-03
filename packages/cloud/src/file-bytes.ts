import type { FileBytes } from "../../daemon/src/files.js";

/**
 * The bytes of a workspace's pictures in R2, Cloudflare's file storage, one file for each picture under the
 * workspace's own folder. R2 keeps a file whole or not at all, so a picture cut short is never found.
 */
export class R2FileBytes implements FileBytes {
  constructor(private readonly bucket: R2Bucket) {}

  /** The folder of a workspace's pictures. A name is never allowed to reach outside it. */
  private folder(groupId: string): string {
    return `workspaces/${part(groupId)}/pictures/`;
  }

  async write(groupId: string, id: string, bytes: Uint8Array): Promise<void> {
    await this.bucket.put(this.folder(groupId) + part(id), bytes);
  }

  async open(groupId: string, id: string): Promise<ReadableStream<Uint8Array> | null> {
    const found = await this.bucket.get(this.folder(groupId) + part(id));
    return found ? (found.body as ReadableStream<Uint8Array>) : null;
  }

  async remove(groupId: string, id: string): Promise<void> {
    await this.bucket.delete(this.folder(groupId) + part(id));
  }

  async removeGroup(groupId: string): Promise<void> {
    const prefix = this.folder(groupId);
    let cursor: string | undefined;
    do {
      const page = await this.bucket.list({ prefix, ...(cursor !== undefined && { cursor }) });
      if (page.objects.length > 0) await this.bucket.delete(page.objects.map((each) => each.key));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor !== undefined);
  }
}

/** One part of a file's name, as the Node host takes the last part of a path: no folder can be named in it. */
function part(name: string): string {
  const last = name.split(/[\\/]/).pop() ?? "";
  if (last === "" || last === "." || last === "..") throw new Error(`"${name}" is not a name a picture can be kept under.`);
  return last;
}
