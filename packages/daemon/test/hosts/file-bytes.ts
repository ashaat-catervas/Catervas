import { describe, expect, it } from "vitest";
import type { FileBytes } from "../../src/files.js";

/**
 * What every keeper of pictures' bytes must do, whichever host it belongs to.
 * `make` gives a new, empty keeper for each test.
 */
export function describeFileBytes(name: string, make: () => FileBytes | Promise<FileBytes>): void {
  const read = async (stream: ReadableStream<Uint8Array> | null) =>
    stream === null ? null : Buffer.from(await new Response(stream).arrayBuffer());

  describe(`${name}: the bytes of a workspace's pictures`, () => {
    it("gives back what was written, under the workspace and the id", async () => {
      const bytes = await make();
      await bytes.write("grp_a", "file_1", Buffer.from("one"));
      await bytes.write("grp_b", "file_1", Buffer.from("other"));
      expect(await read(await bytes.open("grp_a", "file_1"))).toEqual(Buffer.from("one"));
      expect(await read(await bytes.open("grp_b", "file_1"))).toEqual(Buffer.from("other"));
      expect(await bytes.open("grp_a", "file_2")).toBeNull();
    });

    it("forgets one picture, and every picture of a workspace", async () => {
      const bytes = await make();
      await bytes.write("grp_a", "file_1", Buffer.from("one"));
      await bytes.write("grp_a", "file_2", Buffer.from("two"));
      await bytes.write("grp_b", "file_3", Buffer.from("three"));
      await bytes.remove("grp_a", "file_1");
      expect(await bytes.open("grp_a", "file_1")).toBeNull();
      await bytes.removeGroup("grp_a");
      expect(await bytes.open("grp_a", "file_2")).toBeNull();
      expect(await read(await bytes.open("grp_b", "file_3"))).toEqual(Buffer.from("three"));
      // Forgetting what is not there is not a fault.
      await bytes.remove("grp_a", "file_9");
      await bytes.removeGroup("grp_never");
    });

    it("keeps a large picture whole", async () => {
      const bytes = await make();
      const large = Buffer.alloc(5 * 1024 * 1024, 7);
      await bytes.write("grp_a", "file_big", large);
      expect((await read(await bytes.open("grp_a", "file_big")))?.equals(large)).toBe(true);
    });
  });
}
