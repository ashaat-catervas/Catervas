/*
 * A zip file, written without compression and without any library, so that the workspace export can make Excel
 * files where only Node and this package are at hand. Each file is stored as it is, with the checksum zip readers
 * check. Names are UTF-8. Kept small on purpose: no folders of their own, no dates, no zip64, so at most 65,535
 * files and 4 GB.
 */

const TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The CRC-32 checksum a zip file keeps for each file. */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** The two headers a zip file keeps for one stored file: the one before its bytes, and its line in the list at the end. */
function headers(name: Uint8Array, data: Uint8Array, offset: number): { local: Uint8Array; central: Uint8Array } {
  const crc = crc32(data);
  const local = new Uint8Array(30 + name.length);
  const l = new DataView(local.buffer);
  l.setUint32(0, 0x04034b50, true);
  l.setUint16(4, 20, true);
  l.setUint16(6, 0x0800, true); // UTF-8 names
  l.setUint16(8, 0, true); // stored
  l.setUint32(14, crc, true);
  l.setUint32(18, data.length, true);
  l.setUint32(22, data.length, true);
  l.setUint16(26, name.length, true);
  local.set(name, 30);
  const central = new Uint8Array(46 + name.length);
  const c = new DataView(central.buffer);
  c.setUint32(0, 0x02014b50, true);
  c.setUint16(4, 20, true);
  c.setUint16(6, 20, true);
  c.setUint16(8, 0x0800, true);
  c.setUint16(10, 0, true);
  c.setUint32(16, crc, true);
  c.setUint32(20, data.length, true);
  c.setUint32(24, data.length, true);
  c.setUint16(28, name.length, true);
  c.setUint32(42, offset, true);
  central.set(name, 46);
  return { local, central };
}

/** The end of a zip file: how many files it holds, and where the list of them starts and how long it is. */
function ending(count: number, centralSize: number, offset: number): Uint8Array {
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, count, true);
  e.setUint16(10, count, true);
  e.setUint32(12, centralSize, true);
  e.setUint32(16, offset, true);
  return end;
}

/** The files, by their paths inside the zip, as the bytes of a zip file. */
export function zipFiles(files: Record<string, Uint8Array>): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [path, data] of Object.entries(files)) {
    const { local, central } = headers(encoder.encode(path), data, offset);
    locals.push(local, data);
    centrals.push(central);
    offset += local.length + data.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = ending(centrals.length, centralSize, offset);
  const out = new Uint8Array(offset + centralSize + end.length);
  let at = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * A zip file sent as it is made: each file is read from `files` only when the one before it is sent, so that only one
 * file's bytes are held at a time. The same zip as `zipFiles`, for a workspace whose files are too many to hold at once.
 */
export function zipStream(files: AsyncIterable<{ path: string; bytes: Uint8Array }>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const iterator = files[Symbol.asyncIterator]();
  const centrals: Uint8Array[] = [];
  let offset = 0;
  let ended = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (ended) return;
      const next = await iterator.next();
      if (next.done) {
        ended = true;
        const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
        for (const central of centrals) controller.enqueue(central);
        controller.enqueue(ending(centrals.length, centralSize, offset));
        controller.close();
        return;
      }
      const { path, bytes } = next.value;
      const { local, central } = headers(encoder.encode(path), bytes, offset);
      controller.enqueue(local);
      controller.enqueue(bytes);
      centrals.push(central);
      offset += local.length + bytes.length;
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}
