import { describe, expect, it } from "vitest";
import { zipFiles, zipStream } from "../src/zip.js";

describe("zip files", () => {
  it("sends the same zip as it is made as when it is made whole", async () => {
    const encoder = new TextEncoder();
    const files = { "a.txt": encoder.encode("first"), "pages/Été.md": encoder.encode("# Été\n"), "empty.bin": new Uint8Array() };
    async function* each() {
      for (const [path, bytes] of Object.entries(files)) yield { path, bytes };
    }
    const sent = new Uint8Array(await new Response(zipStream(each())).arrayBuffer());
    expect(sent).toEqual(zipFiles(files));
  });
});
