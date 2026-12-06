import { spawnSync } from "node:child_process";
import zlib from "node:zlib";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Design, daemonPaths } from "@catervas/core";
import { type GroupView, type KanbanBoard, type KanbanCardDetail } from "../src/index.js";
import { signingKey } from "../src/s3.js";
import { powerPoint, unlockExport, type ExportManifest } from "../src/workspace-export.js";
import { Client, boot, tempHome } from "./helpers.js";

/*
 * A workspace's export into storage that speaks S3. A small stand-in for the storage keeps what it is sent, so that
 * the tests can open every file the export wrote: check that it holds the workspace, and that it holds no key.
 */

/** A stand-in for S3: objects by key, the four calls the export makes, and a switch to refuse every call. */
class FakeS3 {
  readonly objects = new Map<string, Buffer>();
  refuse = false;
  readonly signed: string[] = [];
  private server = http.createServer((request, response) => void this.answer(request, response));
  origin = "";

  async start(): Promise<void> {
    await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    this.origin = `http://127.0.0.1:${(this.server.address() as { port: number }).port}`;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private async answer(request: http.IncomingMessage, response: http.ServerResponse): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const auth = request.headers.authorization ?? "";
    this.signed.push(auth);
    if (this.refuse || !/^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=[a-z0-9;-]+, Signature=[0-9a-f]{64}$/.test(auth)) {
      response.writeHead(403, { "content-type": "application/xml" }).end("<Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>");
      return;
    }
    const url = new URL(request.url!, this.origin);
    const [, bucket, ...rest] = url.pathname.split("/");
    if (bucket !== "exports") {
      response.writeHead(404).end("<Error><Code>NoSuchBucket</Code></Error>");
      return;
    }
    const key = rest.map(decodeURIComponent).join("/");
    if (request.method === "PUT") {
      this.objects.set(key, Buffer.concat(chunks));
      response.writeHead(200).end();
    } else if (request.method === "DELETE") {
      this.objects.delete(key);
      response.writeHead(204).end();
    } else if (request.method === "GET" && key === "") {
      const prefix = url.searchParams.get("prefix") ?? "";
      const found = [...this.objects].filter(([each]) => each.startsWith(prefix));
      const items = found.map(([each, body]) => `<Contents><Key>${each.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</Key><Size>${body.length}</Size></Contents>`).join("");
      response.writeHead(200, { "content-type": "application/xml" }).end(`<ListBucketResult><IsTruncated>false</IsTruncated>${items}</ListBucketResult>`);
    } else if (request.method === "GET") {
      const body = this.objects.get(key);
      if (body) response.writeHead(200).end(body);
      else response.writeHead(404).end();
    } else response.writeHead(405).end();
  }

  /** The folders of exports under a prefix, and one export's files by their paths inside its folder. */
  folders(): string[] {
    return [...new Set([...this.objects.keys()].map((key) => key.split("/").slice(0, 3).join("/")))].sort();
  }

  filesOf(folder: string): Map<string, Uint8Array> {
    return new Map([...this.objects].filter(([key]) => key.startsWith(`${folder}/`)).map(([key, body]) => [key.slice(folder.length + 1), new Uint8Array(body)]));
  }
}

/** The files inside a zip (an Office file is one), read from its central directory. */
function unzip(bytes: Uint8Array): Map<string, Buffer> {
  const zip = Buffer.from(bytes);
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const found = new Map<string, Buffer>();
  for (let index = 0; index < count; index++) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const extra = zip.readUInt16LE(at + 30);
    const comment = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString("utf8");
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + size);
    found.set(name, method === 8 ? zlib.inflateRawSync(raw) : raw);
    at += 46 + nameLength + extra + comment;
  }
  return found;
}

/** A picture of one dot, as a PNG file. */
const DOT = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

let home: string;
let client: Client;
let s3: FakeS3;
let group: GroupView;

const settings = (more: Record<string, unknown> = {}) => ({
  endpoint: s3.origin,
  region: "auto",
  bucket: "exports",
  prefix: "catervas",
  accessKeyId: "AKIDEXAMPLE",
  secretAccessKey: "THE-STORAGE-SECRET-ACCESS-KEY",
  ...more,
});
const run = () => client.call<{ folder: string; files: number }>("POST", `/api/groups/${group.id}/export/run`);

beforeAll(async () => {
  s3 = new FakeS3();
  await s3.start();
  home = tempHome();
  client = await boot(home, undefined, { exportCheckMs: 3_600_000 });
  group = await client.call<GroupView>("POST", "/api/groups", { name: "Acme Ltd" });
  // Content of every kind.
  const page = await client.call<{ id: string }>("POST", `/api/groups/${group.id}/items`, { kind: "page", name: "Plan" });
  const read = await client.call<{ revision: number }>("GET", `/api/items/${page.id}`);
  await client.call("PUT", `/api/items/${page.id}/content`, { content: { markdown: "# Plan\n\nOpen the shop in March.", blocks: null }, revision: read.revision });
  const sheet = await client.call<{ id: string; revision: number }>("POST", `/api/groups/${group.id}/items`, { kind: "spreadsheet", name: "Prices" });
  expect(sheet.id).toMatch(/./);
  const card = await client.call<KanbanCardDetail>("POST", `/api/groups/${group.id}/kanban/cards`, { title: "Order the boxes" });
  await client.call("POST", `/api/groups/${group.id}/kanban/cards`, { title: "Count the old ones", parentId: card.id });
  await client.call("POST", `/api/groups/${group.id}/kanban/cards/${card.id}/comments`, { body: "Ask two suppliers." });
  await fetch(`${client.daemon.url}/api/groups/${group.id}/kanban/cards/${card.id}/files?name=quote.txt`, {
    method: "POST",
    headers: { authorization: `Bearer ${client.daemon.token}`, "content-type": "application/octet-stream" },
    body: "Quote: 120 boxes.",
  });
});

afterAll(async () => {
  await client.daemon.close();
  await s3.stop();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("slides in the export", () => {
  it("writes a design as a PowerPoint file, with its words, shapes and pictures", async () => {
    const design = Design.parse({
      as: "slides",
      size: { w: 1920, h: 1080 },
      colours: [],
      pages: [
        {
          id: "pg_one",
          background: "#0C0E10",
          pieces: [
            { id: "pc_title", kind: "text", x: 100, y: 100, w: 1200, text: "Open the shop in March" },
            { id: "pc_box", kind: "shape", x: 100, y: 400, w: 300, h: 200, fill: "#8FA396" },
            { id: "pc_line", kind: "line", x1: 100, y1: 700, x2: 900, y2: 650 },
            { id: "pc_dot", kind: "picture", x: 1400, y: 400, w: 400, h: 200, file: "fil_dot", fit: "fill" },
            { id: "pc_gone", kind: "picture", x: 1400, y: 700, w: 200, h: 200, file: "fil_gone" },
          ],
        },
        { id: "pg_two", pieces: [{ id: "pc_more", kind: "text", x: 100, y: 100, w: 800, text: "Second slide" }] },
      ],
    });
    const pptx = await powerPoint({ name: "Launch deck", design }, [{ id: "fil_dot", name: "dot.png", type: "image/png", size: DOT.length, bytes: async () => new Uint8Array(DOT) }]);
    const parts = unzip(pptx);
    expect([...parts.keys()]).toEqual(expect.arrayContaining(["ppt/presentation.xml", "ppt/slides/slide1.xml", "ppt/slides/slide2.xml"]));
    const first = parts.get("ppt/slides/slide1.xml")!.toString("utf8");
    expect(first).toContain("Open the shop in March");
    expect(first).toContain('<a:srgbClr val="8FA396"/>');
    expect(parts.get("ppt/slides/slide2.xml")!.toString("utf8")).toContain("Second slide");
    // The one picture whose file exists is in the file, cut to fill its wide box; the missing one is left out.
    const media = [...parts.keys()].filter((name) => name.startsWith("ppt/media/") && !name.endsWith("/"));
    expect(media).toHaveLength(1);
    expect(parts.get(media[0]!)!.equals(DOT)).toBe(true);
    expect(first).toMatch(/<a:srcRect l="0" r="0" t="25000" b="25000"\/>/);
    expect(parts.get("docProps/core.xml")!.toString("utf8")).toContain("Launch deck");
  });
});

describe("the workspace export", () => {
  it("signs its calls to the storage as AWS Signature Version 4 says", () => {
    // The example key of AWS's own documentation for deriving a signing key.
    expect(signingKey("wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", "20120215", "us-east-1", "iam").toString("hex")).toBe(
      "f4780e2d9f65fa895f9c67b32ce1baf0b0d8a43505a000a1a9e090d414db404d",
    );
  });

  it("keeps the storage's secret key out of what the dashboard reads", async () => {
    const view = await client.call<{ settings: Record<string, unknown> }>("PUT", `/api/groups/${group.id}/export`, settings());
    expect(view.settings).toMatchObject({ bucket: "exports", secretSaved: true, locked: false, keep: 30, frequency: "daily", time: "02:00" });
    expect(JSON.stringify(view)).not.toContain("THE-STORAGE-SECRET-ACCESS-KEY");
  });

  it("writes every kind of content in forms people open, checks that it all arrived, and holds no key", async () => {
    const made = await run();
    const files = s3.filesOf(made.folder);
    const names = [...files.keys()].sort();
    expect(names).toEqual(
      expect.arrayContaining(["README.txt", "board.md", "catervas.json", "manifest.json", "people.csv", "pages/Plan.md", "pages/history.json", "spreadsheets/Prices.xlsx", "files/quote.txt"]),
    );
    const textOf = (name: string) => Buffer.from(files.get(name)!).toString("utf8");
    expect(textOf("pages/Plan.md")).toContain("Open the shop in March.");
    expect(textOf("board.md")).toContain("**Order the boxes**");
    expect(textOf("board.md")).toContain("  - **Count the old ones**");
    expect(textOf("board.md")).toContain("Ask two suppliers.");
    expect(textOf("files/quote.txt")).toBe("Quote: 120 boxes.");
    // The calendar left Catervas for its launch (owner, 29 November 2026), so an export holds none.
    expect(names).not.toContain("calendar.json");
    // The Excel file is a zip holding a workbook.
    const xlsx = Buffer.from(files.get("spreadsheets/Prices.xlsx")!);
    expect(xlsx.subarray(0, 2).toString()).toBe("PK");
    expect(xlsx.includes(Buffer.from("xl/workbook.xml"))).toBe(true);
    // The manifest lists every other file with its size.
    const manifest = JSON.parse(textOf("manifest.json")) as ExportManifest;
    expect(manifest.files.map((file) => file.path).sort()).toEqual(names.filter((name) => name !== "manifest.json"));

    // No secret Catervas keeps is in any file: not the storage's key, not any value of the vault, not the vault's own key.
    const secrets = ["THE-STORAGE-SECRET-ACCESS-KEY"];
    const paths = daemonPaths(home);
    for (const file of [paths.vault, `${paths.vault}.key`, path.join(home, "vault.key")]) {
      if (fs.existsSync(file)) secrets.push(fs.readFileSync(file).toString("base64").slice(0, 40));
    }
    for (const [name, bytes] of files) {
      const body = Buffer.from(bytes);
      for (const secret of secrets) expect(body.includes(Buffer.from(secret)), `${secret.slice(0, 12)}… in ${name}`).toBe(false);
    }
    expect((await client.call<{ lastSuccessAt: number | null; failures: number }>("GET", `/api/groups/${group.id}/export`)).failures).toBe(0);
  });

  it("locks an export with a passphrase it does not keep, which opens it again", async () => {
    await client.call("PUT", `/api/groups/${group.id}/export`, settings({ secretAccessKey: undefined, passphrase: "correct horse battery staple" }));
    const made = await run();
    const files = s3.filesOf(made.folder);
    const manifest = JSON.parse(Buffer.from(files.get("manifest.json")!).toString("utf8")) as ExportManifest;
    expect(manifest.lock?.kind).toBe("x25519-aes256gcm");
    expect([...files.keys()].some((name) => name.endsWith(".md"))).toBe(false);
    for (const bytes of files.values()) expect(Buffer.from(bytes).includes(Buffer.from("Open the shop in March."))).toBe(false);
    files.delete("manifest.json");
    const opened = unlockExport(files, manifest, "correct horse battery staple");
    expect(Buffer.from(opened.get("pages/Plan.md")!).toString("utf8")).toContain("Open the shop in March.");
    expect(() => unlockExport(files, manifest, "wrong horse battery staple")).toThrow(/does not open/);
    // The command-line tool opens it too, from a folder copied out of the storage.
    const copied = path.join(home, "copied-export");
    for (const [name, bytes] of [...files, ["manifest.json", new TextEncoder().encode(JSON.stringify(manifest))] as const]) {
      fs.mkdirSync(path.dirname(path.join(copied, name)), { recursive: true });
      fs.writeFileSync(path.join(copied, name), bytes);
    }
    const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "cli", "dist", "main.js");
    const ran = spawnSync(process.execPath, [cli, "unlock-export", copied], { env: { ...process.env, CATERVAS_HOME: home, CATERVAS_EXPORT_PASSPHRASE: "correct horse battery staple" }, encoding: "utf8" });
    expect(ran.stdout).toContain("Opened");
    expect(fs.readFileSync(path.join(`${copied}-opened`, "pages", "Plan.md"), "utf8")).toContain("Open the shop in March.");
    // The passphrase is kept nowhere Catervas can read it.
    const db = fs.readFileSync(daemonPaths(home).db);
    expect(db.includes(Buffer.from("correct horse battery staple"))).toBe(false);
    await client.call("PUT", `/api/groups/${group.id}/export`, settings({ secretAccessKey: undefined, passphrase: null }));
  });

  it("keeps only the newest exports, as many as it is told to", async () => {
    await client.call("PUT", `/api/groups/${group.id}/export`, settings({ secretAccessKey: undefined, keep: 2 }));
    await run();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const last = await run();
    const folders = s3.folders();
    expect(folders).toHaveLength(2);
    expect(folders.at(-1)).toBe(last.folder);
  });

  it("tells the person after three failures in a row, and takes the card away once an export works", async () => {
    s3.refuse = true;
    for (let i = 0; i < 3; i++) await expect(run()).rejects.toMatchObject({ status: 502, message: expect.stringContaining("refused the access keys") });
    const title = "The workspace's export failed three times in a row";
    const cards = (await client.call<KanbanBoard>("GET", `/api/groups/${group.id}/kanban`)).cards.filter((card) => card.title === title);
    expect(cards).toHaveLength(1);
    expect((await client.call<{ failures: number; lastError: string }>("GET", `/api/groups/${group.id}/export`)).failures).toBe(3);
    s3.refuse = false;
    await run();
    expect((await client.call<KanbanBoard>("GET", `/api/groups/${group.id}/kanban`)).cards.filter((card) => card.title === title)).toEqual([]);
  });

  it("is refused without a secret key, and with a passphrase that is too short", async () => {
    const other = await client.call<GroupView>("POST", "/api/groups", { name: "Other" });
    await expect(client.call("PUT", `/api/groups/${other.id}/export`, settings({ secretAccessKey: undefined }))).rejects.toMatchObject({ status: 400 });
    await expect(client.call("PUT", `/api/groups/${other.id}/export`, settings({ passphrase: "short" }))).rejects.toMatchObject({ status: 400 });
  });
});
