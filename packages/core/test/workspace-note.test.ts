import { describe, expect, it } from "vitest";
import { readAttachmentNote } from "../src/attachments.js";
import { withoutWorkspaceNote, withWorkspaceNote, WORKSPACE_NOTE_END, WORKSPACE_NOTE_START } from "../src/workspace-note.js";

/*
 * The note on what is going on in a workspace, which Catervas adds at the end of a conversation's first message
 * (29 November 2026). It is for the agent; the chat and the Slack and Discord threads take it off again.
 */

describe("the workspace note on a message", () => {
  it("goes at the end between its marks, and comes off again", () => {
    const sent = withWorkspaceNote("Plan my week.", "- In \"Doing\": Launch post");
    expect(sent).toBe(`Plan my week.\n\n${WORKSPACE_NOTE_START}\n- In "Doing": Launch post\n${WORKSPACE_NOTE_END}`);
    expect(withoutWorkspaceNote(sent)).toEqual({ body: "Plan my week.", note: '- In "Doing": Launch post' });
  });

  it("leaves a message as it was when there is nothing to note, or when the marks are not Catervas's", () => {
    expect(withWorkspaceNote("Hello", "  ")).toBe("Hello");
    expect(withoutWorkspaceNote("Hello")).toEqual({ body: "Hello", note: null });
    // Marks a person typed in the middle of a line are not a note.
    const typed = `What does ${WORKSPACE_NOTE_START}x${WORKSPACE_NOTE_END}`;
    expect(withoutWorkspaceNote(typed)).toEqual({ body: typed, note: null });
  });

  it("is a message of its own when the message was empty", () => {
    const sent = withWorkspaceNote("", "- Goal: ship");
    expect(sent).toBe(`${WORKSPACE_NOTE_START}\n- Goal: ship\n${WORKSPACE_NOTE_END}`);
    expect(withoutWorkspaceNote(sent)).toEqual({ body: "", note: "- Goal: ship" });
  });

  it("does not hide the files a message carried", () => {
    const withFiles = "Look at this\n\nThe person attached this file to the message. Read it before you answer:\n- budget.xlsx (12 KB): /work/attachments/budget.xlsx";
    const read = readAttachmentNote(withWorkspaceNote(withFiles, "- Goal: ship"));
    expect(read.body).toBe("Look at this");
    expect(read.files.map((each) => each.name)).toEqual(["budget.xlsx"]);
  });
});
