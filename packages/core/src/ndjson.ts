import { StringDecoder } from "node:string_decoder";
import type { Readable, Writable } from "node:stream";

/**
 * Calls `onLine` for every complete line arriving on a stream. Both ACP and the
 * daemon-to-runner link send one JSON message per line.
 */
export function onLines(stream: Readable, onLine: (line: string) => void): void {
  const decoder = new StringDecoder("utf8");
  let buffer = "";
  stream.on("data", (chunk: Buffer | string) => {
    buffer += typeof chunk === "string" ? chunk : decoder.write(chunk);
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
