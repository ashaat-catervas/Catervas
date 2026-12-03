import { describe, expect, it } from "vitest";
import { clock, insertSpoken, isShortcut, joinResults, microphoneProblem, recordingType, speechProblem } from "../src/voice.js";

describe("putting spoken words in the message box", () => {
  it("fills an empty box", () => {
    expect(insertSpoken("", 0, 0, "  Fix the login page.  ")).toEqual({
      text: "Fix the login page.",
      cursor: 19,
    });
  });

  it("adds a space after what is already written, and leaves the cursor after the words", () => {
    expect(insertSpoken("Please", 6, 6, "fix the tests")).toEqual({ text: "Please fix the tests", cursor: 20 });
    expect(insertSpoken("Please ", 7, 7, "fix it")).toEqual({ text: "Please fix it", cursor: 13 });
  });

  it("goes in at the cursor without touching the rest", () => {
    const result = insertSpoken("Open then commit", 5, 5, "the file");
    expect(result.text).toBe("Open the file then commit");
    expect(result.cursor).toBe(14);
  });

  it("needs no space before punctuation that follows", () => {
    expect(insertSpoken("Run .", 4, 4, "the tests").text).toBe("Run the tests.");
    expect(insertSpoken("Run, please", 3, 3, "the tests").text).toBe("Run the tests, please");
  });

  it("replaces selected text", () => {
    expect(insertSpoken("Delete this file", 7, 11, "that").text).toBe("Delete that file");
  });

  it("changes nothing when nothing was heard", () => {
    expect(insertSpoken("Keep me", 4, 4, "   ")).toEqual({ text: "Keep me", cursor: 4 });
  });
});

describe("recording", () => {
  it("prefers Opus, and takes MP4 where that is all the browser makes, as in Safari", () => {
    expect(recordingType(() => true)).toBe("audio/webm;codecs=opus");
    expect(recordingType((type) => type.startsWith("audio/ogg"))).toBe("audio/ogg;codecs=opus");
    expect(recordingType((type) => type === "audio/mp4")).toBe("audio/mp4");
    expect(recordingType(() => false)).toBeUndefined();
  });

  it("shows the time spoken as minutes and seconds", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(7_900)).toBe("0:07");
    expect(clock(102_000)).toBe("1:42");
  });

  it("knows the shortcut, and nothing like it", () => {
    const keys = { code: "Space", ctrlKey: true, shiftKey: true, altKey: false, metaKey: false };
    expect(isShortcut(keys)).toBe(true);
    expect(isShortcut({ ...keys, shiftKey: false })).toBe(false);
    expect(isShortcut({ ...keys, metaKey: true })).toBe(false);
    expect(isShortcut({ ...keys, code: "KeyM" })).toBe(false);
  });

  it("says in words why the microphone could not be used", () => {
    expect(microphoneProblem("NotAllowedError")).toMatch(/not allowed to use the microphone/);
    expect(microphoneProblem("NotFoundError")).toMatch(/No microphone was found/);
    expect(microphoneProblem("insecure")).toMatch(/localhost/);
    expect(microphoneProblem("SomethingNew")).toBe("The microphone could not be started.");
  });
});

describe("the browser's own speech recognition", () => {
  it("joins what it has heard so far, settled and unsure alike", () => {
    expect(
      joinResults([
        { transcript: "Fix the login", isFinal: true },
        { transcript: " page please", isFinal: false },
      ]),
    ).toEqual({ text: "Fix the login page please", settled: false });
    expect(joinResults([{ transcript: "Done.", isFinal: true }])).toEqual({ text: "Done.", settled: true });
    expect(joinResults([])).toEqual({ text: "", settled: true });
  });

  it("explains its errors in words, and stays quiet when it was stopped on purpose", () => {
    expect(speechProblem("no-speech")).toMatch(/No words were heard/);
    expect(speechProblem("not-allowed")).toMatch(/not allowed to use the microphone/);
    expect(speechProblem("unsupported")).toMatch(/Chrome, Edge or Safari/);
    expect(speechProblem("aborted")).toBeNull();
    expect(speechProblem("did-not-start")).toMatch(/did not start.*Chromium/);
  });
});
