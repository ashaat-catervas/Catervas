import { MAX_ATTACHMENTS, attachmentKind, attachmentProblem, tooManySentence, type AttachmentGroup } from "@catervas/core";

/**
 * A file the person attached to the message they are writing. Each is uploaded on its own as soon as it is
 * attached; until the upload has its id back, the message cannot be sent.
 */
export interface Attached {
  /** Tells this file apart from the others in the box, while it has no id yet. */
  key: string;
  name: string;
  bytes: number;
  group: AttachmentGroup;
  /** The id the upload was given, or null while it is on its way. */
  id: string | null;
}

/** What an upload of one file gives back. */
export interface UploadAnswer {
  id: string;
}

/** Whether what is being dragged holds files from the computer, rather than text or a link. */
export function dragHoldsFiles(types: readonly string[] | undefined): boolean {
  return Array.from(types ?? []).includes("Files");
}

let nextKey = 1;

/**
 * Choose which of the files a person chose or dropped can be attached. A file of a kind that is not accepted, or
 * that is too large, is left out and a sentence says why; the others follow those already attached. A file
 * already attached under the same name and size is not added twice. Whether a file's bytes are the kind its name
 * says is checked by Catervas when it is uploaded.
 */
export function chooseFiles(
  files: readonly File[],
  already: readonly Attached[],
): { chosen: { attached: Attached; file: File }[]; refused: string[] } {
  const chosen: { attached: Attached; file: File }[] = [];
  const refused: string[] = [];
  for (const file of files) {
    const problem = attachmentProblem(file.name, file.size);
    if (problem) {
      refused.push(files.length > 1 ? `${file.name}: ${problem}` : problem);
      continue;
    }
    const all = [...already, ...chosen.map((each) => each.attached)];
    if (all.some((each) => each.name === file.name && each.bytes === file.size)) continue;
    if (all.length >= MAX_ATTACHMENTS) {
      refused.push(tooManySentence());
      break;
    }
    const attached: Attached = { key: `file-${nextKey++}`, name: file.name, bytes: file.size, group: attachmentKind(file.name)!.group, id: null };
    chosen.push({ attached, file });
  }
  return { chosen, refused };
}

/**
 * Upload each chosen file, and say how each went: `done` with its id once Catervas has it, or `failed` with the
 * sentence Catervas gave, such as for a program renamed to `.pdf`.
 */
export async function uploadChosen(
  chosen: readonly { attached: Attached; file: File }[],
  upload: (file: File) => Promise<UploadAnswer>,
  report: { done: (key: string, id: string) => void; failed: (key: string, sentence: string) => void },
): Promise<void> {
  await Promise.all(
    chosen.map(async ({ attached, file }) => {
      try {
        report.done(attached.key, (await upload(file)).id);
      } catch (error) {
        report.failed(attached.key, `${attached.name}: ${(error as Error).message}`);
      }
    }),
  );
}

/**
 * Put the files of a message the agent refused back in the box, before any attached since. Catervas let go of
 * their uploads once the message was accepted, so each one the browser still holds is uploaded again: it goes
 * back with no id, and comes in `again` for `uploadChosen`. A file the browser no longer holds goes back as it
 * was, and Catervas says when it is sent that it must be attached again.
 */
export function takeBack(
  sent: readonly Attached[],
  current: readonly Attached[],
  fileOf: (key: string) => File | undefined,
): { attached: Attached[]; again: { attached: Attached; file: File }[] } {
  const again: { attached: Attached; file: File }[] = [];
  const back = sent
    .filter((each) => !current.some((other) => other.key === each.key))
    .map((each) => {
      const file = fileOf(each.key);
      if (!file) return each;
      const attached: Attached = { ...each, id: null };
      again.push({ attached, file });
      return attached;
    });
  return { attached: [...back, ...current], again };
}

/**
 * Ready the files in the box to go to another agent, as when the person picks another agent on Home. Catervas
 * keeps each upload for the agent it was sent for, so every file the browser still holds is uploaded again: it
 * goes back with no id and a new key, so that a late answer to the upload for the first agent is not taken for
 * it, and comes in `again` for `uploadChosen`. A file the browser no longer holds leaves the box.
 */
export function forAnotherAgent(
  current: readonly Attached[],
  fileOf: (key: string) => File | undefined,
): { attached: Attached[]; again: { attached: Attached; file: File }[] } {
  const again: { attached: Attached; file: File }[] = [];
  for (const each of current) {
    const file = fileOf(each.key);
    if (file) again.push({ attached: { ...each, key: `file-${nextKey++}`, id: null }, file });
  }
  return { attached: again.map((each) => each.attached), again };
}

/** Whether every attached file has been uploaded, so that the message can go. */
export function allUploaded(attached: readonly Attached[]): boolean {
  return attached.every((each) => each.id !== null);
}

/** The files held by a drop, in the order they were dropped. */
export function droppedFiles(transfer: { files?: ArrayLike<File> | null } | null | undefined): File[] {
  return Array.from(transfer?.files ?? []);
}
