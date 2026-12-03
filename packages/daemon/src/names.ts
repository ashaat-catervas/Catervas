import { randomBytes } from "node:crypto";

const ADJECTIVES = [
  "amber", "brisk", "calm", "clever", "bright", "eager", "gentle", "keen",
  "lively", "mellow", "nimble", "quiet", "steady", "swift", "vivid", "warm",
];
const NOUNS = [
  "otter", "falcon", "maple", "harbor", "comet", "willow", "heron", "ember",
  "summit", "meadow", "lynx", "cedar", "delta", "sparrow", "quartz", "river",
];

function pick(words: string[]): string {
  return words[randomBytes(1)[0]! % words.length]!;
}

/** A friendly default name, so creating an agent never requires typing one. */
export function generateName(taken: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const name = `${pick(ADJECTIVES)}-${pick(NOUNS)}`;
    if (!taken.has(name)) return name;
  }
  return `agent-${randomBytes(3).toString("hex")}`;
}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString("hex")}`;
}
