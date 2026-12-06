import type { Readable, Writable } from "node:stream";

/**
 * Calls `onLine` for every complete line arriving on a stream. Both ACP and the
 * daemon-to-runner link send one JSON message per line.
 *
 * The bytes are read with `TextDecoder`, which Node and browsers both have, rather than Node's `StringDecoder`.
 * This file is part of the main entry of @catervas/core, which the dashboard imports, and the dashboard's
 * live-reload server (`pnpm dev` in packages/web) stopped with a blank page on the import of "node:string_decoder".
 * With `stream: true`, a character whose bytes arrive in two pieces is still read whole.
 */
export function onLines(stream: Readable, onLine: (line: string) => void): void {
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  stream.on("data", (chunk: Uint8Array | string) => {
    buffer += typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      if (line.trim() !== "") onLine(line);
      newline = buffer.indexOf("\n");
    }
  });
}

export function writeLine(stream: Writable, message: unknown): boolean {
  if (stream.destroyed || !stream.writable) return false;
  return stream.write(JSON.stringify(message) + "\n");
}
