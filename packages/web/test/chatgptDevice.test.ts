import { describe, expect, it } from "vitest";
import { CHATGPT_DEVICE_WORDS } from "../src/CloudModelAccount";

// The owner chose the device code for Goose's ChatGPT sign-in in the cloud on 6 December 2026.
describe("the ChatGPT sign-in with a device code", () => {
  it("says what happens next, how long the code works, and what to switch on if OpenAI refuses it", () => {
    expect(CHATGPT_DEVICE_WORDS.waiting("Gus")).toContain("Gus starts again on your ChatGPT plan");
    expect(CHATGPT_DEVICE_WORDS.waiting("Gus")).toContain("15 minutes");
    expect(CHATGPT_DEVICE_WORDS.switchOn).toContain("device code sign-in");
    expect(CHATGPT_DEVICE_WORDS.switchOn).toContain("Security");
  });
});
