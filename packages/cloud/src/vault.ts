import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { CatervasError } from "../../daemon/src/errors.js";
import type { Secrets } from "../../daemon/src/vault.js";

/**
 * The key that locks every vault of a deployment: 32 random bytes written in base64, held as a secret of the
 * deployment, such as a secret in Cloudflare's secrets store, and never in an object's storage. Code outside the
 * containers is the only code that reads it.
 */
export type VaultKeySource = string | { get(): Promise<string> } | undefined;

/** What the vault keeps beside a value: when it was saved, and by whom. Never the value itself. */
export interface VaultEntry {
  savedAt: number;
  savedBy: string | null;
}

interface Sealed extends VaultEntry {
  /** The value's random start for AES-GCM, and the value itself, sealed, each in base64. */
  iv: string;
  data: string;
}

const PREFIX = "vault.";

function base64(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

function unbase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
}

/** The deployment's vault key as its 32 bytes, or null when the deployment gives none. */
export async function vaultKeyBytes(source: VaultKeySource): Promise<Uint8Array<ArrayBuffer> | null> {
  if (source === undefined) return null;
  const text = typeof source === "string" ? source : await source.get();
  if (text.trim() === "") return null;
  const raw = unbase64(text.trim());
  if (raw.length !== 32) throw new Error("The deployment's vault key must be 32 bytes, written in base64.");
  return raw;
}

/** The deployment's vault key, ready to use, or null when the deployment gives none. */
export async function vaultKey(source: VaultKeySource): Promise<CryptoKey | null> {
  const raw = await vaultKeyBytes(source);
  return raw ? crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]) : null;
}

/**
 * The secrets of one object, such as a workspace's model key or an agent's GitHub token, kept sealed in that
 * object's own storage under the deployment's vault key. A value is sealed with its own name, so a sealed value
 * copied to another name does not open. Nothing here hands a value to the dashboard: the routes the Worker serves
 * say only whether a value is kept, when and by whom. A value is opened only by code outside the containers, at
 * the moment it is added to a call on its way out.
 */
export class ObjectVault {
  private key: Promise<CryptoKey | null> | null = null;

  constructor(
    private readonly storage: Pick<SyncKvStorage, "get" | "put" | "delete" | "list">,
    private readonly source: () => VaultKeySource,
  ) {}

  /** Keep a value under a name, in place of any value kept before. */
  async set(name: string, value: string, savedBy: string | null): Promise<VaultEntry> {
    const key = await this.lock();
    if (!key) throw new CatervasError(503, "This deployment has no vault key, so it cannot keep secrets.");
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(name) }, key, new TextEncoder().encode(value));
    const entry: Sealed = { iv: base64(iv), data: base64(new Uint8Array(sealed)), savedAt: Date.now(), savedBy };
    this.storage.put(PREFIX + name, entry);
    return { savedAt: entry.savedAt, savedBy: entry.savedBy };
  }

  /** The value kept under a name, or undefined when there is none or it cannot be opened with this key. */
  async get(name: string): Promise<string | undefined> {
    const entry = this.storage.get<Sealed>(PREFIX + name);
    if (!entry) return undefined;
    const key = await this.lock();
    if (!key) return undefined;
    try {
      const open = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unbase64(entry.iv), additionalData: new TextEncoder().encode(name) }, key, unbase64(entry.data));
      return new TextDecoder().decode(open);
    } catch {
      return undefined;
    }
  }

  /** When a value under this name was saved and by whom, or null when none is kept. */
  entry(name: string): VaultEntry | null {
    const entry = this.storage.get<Sealed>(PREFIX + name);
    return entry ? { savedAt: entry.savedAt, savedBy: entry.savedBy } : null;
  }

  /** The names kept that start with the prefix. */
  names(prefix = ""): string[] {
    return [...this.storage.list<Sealed>({ prefix: PREFIX + prefix })].map(([name]) => name.slice(PREFIX.length));
  }

  /** Forget the value under a name. */
  remove(name: string): boolean {
    return this.storage.delete(PREFIX + name);
  }

  private lock(): Promise<CryptoKey | null> {
    this.key ??= vaultKey(this.source());
    return this.key;
  }
}

/**
 * The same sealed values as `ObjectVault`, through the daemon's `Secrets`, whose every call answers at once, for the
 * daemon's own code that keeps sign-ins, such as `ConnectorSignIn`. It is made once the deployment's key is read.
 */
export class ObjectSecrets implements Secrets {
  constructor(
    private readonly storage: Pick<SyncKvStorage, "get" | "put" | "delete" | "list">,
    private readonly key: Uint8Array,
  ) {}

  get(name: string): string | undefined {
    const entry = this.storage.get<Sealed>(PREFIX + name);
    if (!entry) return undefined;
    try {
      const sealed = Buffer.from(unbase64(entry.data));
      const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(unbase64(entry.iv)));
      decipher.setAAD(Buffer.from(name, "utf8"));
      decipher.setAuthTag(sealed.subarray(sealed.length - 16));
      return Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]).toString("utf8");
    } catch {
      return undefined;
    }
  }

  has(name: string): boolean {
    return this.storage.get(PREFIX + name) !== undefined;
  }

  set(name: string, value: string): void {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(Buffer.from(name, "utf8"));
    // Sealed as Web Crypto seals: the text, then its 16-byte tag, so that `ObjectVault` opens it too.
    const sealed = Buffer.concat([cipher.update(value, "utf8"), cipher.final(), cipher.getAuthTag()]);
    this.storage.put(PREFIX + name, { iv: base64(iv), data: base64(sealed), savedAt: Date.now(), savedBy: null } satisfies Sealed);
  }

  removePrefix(prefix: string): void {
    for (const [name] of [...this.storage.list({ prefix: PREFIX + prefix })]) this.storage.delete(name);
  }
}
