import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  MAX_ATTACHMENTS,
  attachmentBytesProblem,
  attachmentKind,
  attachmentNoteLine,
  attachmentSize,
  safeAttachmentName,
  tooManySentence,
  type AttachmentGroup,
} from "@catervas/core";
import { CatervasError } from "./errors.js";

/** Where in an agent's project folder the files a person attaches are kept. */
export const ATTACHMENTS_FOLDER = "attachments";

/** A file a person attached: the name their computer gave it, and its bytes. */
export interface AttachmentFile {
  name: string;
  bytes: Uint8Array;
}

export interface SavedAttachment {
  /** The name the person's file had, as it is shown in the chat. */
  name: string;
  /** Where the file is, inside the project folder, such as `attachments/3f9a1c2b/notes.md`. */
  relative: string;
  /** Its size in bytes. */
  bytes: number;
}

/**
 * "Save these files as attachments for this agent." This is the one piece that writes a person's files into an
 * agent's project folder. On a person's own computer it writes the disk, with `FolderAttachments`; on the cloud,
 * where the agent's folder is inside a container, a channel into the container takes its place.
 */
export interface AttachmentDrop {
  save(agentId: string, files: AttachmentFile[]): Promise<SavedAttachment[]>;
}

/** Attachments written straight into each agent's project folder on this computer. */
export class FolderAttachments implements AttachmentDrop {
  constructor(private readonly folderOf: (agentId: string) => string) {}

  async save(agentId: string, files: AttachmentFile[]): Promise<SavedAttachment[]> {
    return saveAttachments(this.folderOf(agentId), files);
  }
}

/** The sentence for a file whose bytes are not an accepted kind, naming the file when the person sent several. */
function refusal(name: string, problem: string): CatervasError {
  return new CatervasError(400, `${name}: ${problem}`);
}

/**
 * Check every file, then save each in a folder of its own inside the agent's project folder. Nothing is saved
 * unless every file is acceptable, so a refused message leaves no files behind. The name a person's computer
 * gave is never used as a path: it is cut to its last part and cleaned, and the folder around it is made by
 * Catervas. A project folder that has been replaced by a link elsewhere is refused.
 */
export function saveAttachments(workspace: string, files: AttachmentFile[]): SavedAttachment[] {
  if (files.length > MAX_ATTACHMENTS) throw new CatervasError(400, tooManySentence());
  for (const file of files) {
    const problem = attachmentBytesProblem(file.name, file.bytes);
    if (problem) throw refusal(file.name, problem);
  }
  fs.mkdirSync(workspace, { recursive: true });
  const root = fs.realpathSync(workspace);
  const saved: SavedAttachment[] = [];
  for (const file of files) {
    const folder = randomBytes(4).toString("hex");
    const directory = path.join(root, ATTACHMENTS_FOLDER, folder);
    fs.mkdirSync(directory, { recursive: true });
    // A folder that leads outside the project folder, such as one the agent replaced with a link, is not written to.
    const real = fs.realpathSync(directory);
    if (real !== path.join(root, ATTACHMENTS_FOLDER, folder)) {
      throw new CatervasError(400, "The agent's attachments folder leads outside its project folder, so nothing was saved.");
    }
    const name = safeAttachmentName(file.name);
    fs.writeFileSync(path.join(real, name), file.bytes, { flag: "wx", mode: 0o600 });
    saved.push({ name: file.name, relative: path.posix.join(ATTACHMENTS_FOLDER, folder, name), bytes: file.bytes.byteLength });
  }
  return saved;
}

/** A name fit to show in the note: one line, without the marks the note itself uses to separate its parts. */
function shownName(name: string): string {
  return name.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").trim() || "file";
}

/**
 * The lines added to a message, telling the agent which files came with it and where they are. An agent in a
 * workspace is told to give a changed file back with give_file; one in no workspace has no such tool, and is told
 * to say where the result is instead.
 */
export function attachmentNote(saved: SavedAttachment[], projectFolder: string, canGive: boolean): string {
  const lines = saved.map((file) =>
    attachmentNoteLine({ name: shownName(file.name), size: attachmentSize(file.bytes), path: path.posix.join(projectFolder, file.relative) }),
  );
  const one = saved.length === 1;
  return [
    `The person attached ${one ? "this file" : "these files"} to the message. Read ${one ? "it" : "them"} before you answer:`,
    ...lines,
    canGive
      ? "If you change a file, save the result under a new name beside it and give it to the person with give_file. Never overwrite the file the person sent."
      : "If you change a file, save the result under a new name beside it and say in your reply where it is. Never overwrite the file the person sent.",
  ].join("\n");
}

/** A file uploaded for a message that has not been sent yet, as the chat is told of it. */
export interface UploadView {
  id: string;
  name: string;
  bytes: number;
  group: AttachmentGroup;
}

interface UploadRecord {
  agentId: string;
  name: string;
  bytes: number;
  createdAt: number;
}

/** How long an uploaded file waits for the message it was meant for, before it is removed. */
export const UPLOAD_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** How often the uploads are looked through for ones nobody used. */
const SWEEP_EVERY_MS = 60 * 60 * 1000;
const UPLOAD_ID = /^[0-9a-f]{24}$/;

/**
 * Files a person uploaded while writing a message, waiting for the message that names them. The chat uploads
 * each file on its own, as raw bytes, as soon as it is attached, and the message then names the ids it got back,
 * so that no one request carries more than one file. Each file is checked when it arrives, so a refusal is shown
 * at once. A file is kept here, outside every agent's folder, until its message is sent; one that no message
 * used is removed after a day. What is kept survives a restart of Catervas.
 */
export class Uploads {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly folder: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Check a file and keep it for a message to come. */
  take(agentId: string, name: string, bytes: Uint8Array): UploadView {
    const problem = attachmentBytesProblem(name, bytes);
    if (problem) throw new CatervasError(400, problem);
    this.sweep();
    fs.mkdirSync(this.folder, { recursive: true, mode: 0o700 });
    const id = randomBytes(12).toString("hex");
    fs.writeFileSync(path.join(this.folder, id), bytes, { flag: "wx", mode: 0o600 });
    const record: UploadRecord = { agentId, name, bytes: bytes.byteLength, createdAt: this.now() };
    fs.writeFileSync(path.join(this.folder, `${id}.json`), JSON.stringify(record), { flag: "wx", mode: 0o600 });
    return { id, name, bytes: bytes.byteLength, group: attachmentKind(name)!.group };
  }

  /**
   * The files with these ids, for a message to this agent. An id that is unknown, has been removed, or was
   * uploaded for another agent is refused, and then none of the files is given.
   */
  claim(agentId: string, ids: readonly string[]): AttachmentFile[] {
    if (ids.length > MAX_ATTACHMENTS) throw new CatervasError(400, tooManySentence());
    return ids.map((id) => {
      const record = UPLOAD_ID.test(id) ? this.record(id) : null;
      if (!record || record.agentId !== agentId) {
        throw new CatervasError(400, "One of the attached files is no longer waiting to be sent. Remove it and attach it again.");
      }
      return { name: record.name, bytes: fs.readFileSync(path.join(this.folder, id)) };
    });
  }

  /** Remove files once the message that named them has been sent. */
  forget(ids: readonly string[]): void {
    for (const id of ids) if (UPLOAD_ID.test(id)) this.remove(id);
  }

  /** Remove every upload older than a day, and any half-written one left behind. */
  sweep(): void {
    let names: string[];
    try {
      names = fs.readdirSync(this.folder);
    } catch {
      return;
    }
    const oldest = this.now() - UPLOAD_LIFETIME_MS;
    for (const name of names) {
      const id = name.replace(/\.json$/, "");
      if (!UPLOAD_ID.test(id)) continue;
      const record = this.record(id);
      if (record ? record.createdAt < oldest : this.modifiedBefore(path.join(this.folder, name), oldest)) this.remove(id);
    }
  }

  /** Begin looking for unused uploads now, and every hour after. */
  start(): void {
    this.sweep();
    if (this.timer) return;
    this.timer = setInterval(() => this.sweep(), SWEEP_EVERY_MS);
    this.timer.unref();
  }

  close(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private record(id: string): UploadRecord | null {
    try {
      const record = JSON.parse(fs.readFileSync(path.join(this.folder, `${id}.json`), "utf8")) as UploadRecord;
      return fs.existsSync(path.join(this.folder, id)) ? record : null;
    } catch {
      return null;
    }
  }

  private modifiedBefore(file: string, time: number): boolean {
    try {
      return fs.statSync(file).mtimeMs < time;
    } catch {
      return false;
    }
  }

  private remove(id: string): void {
    fs.rmSync(path.join(this.folder, id), { force: true });
    fs.rmSync(path.join(this.folder, `${id}.json`), { force: true });
  }
}
