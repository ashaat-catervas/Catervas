import { describe, expect, it } from "vitest";
import { onlyNoKeyRefusal, withoutNoKeyReason } from "../src/Chat";

// The QA of 7 December 2026 found one missing model key said three times on one screen: the reply, the failed run's
// line and the notice above the message box. While the notice shows, the other two do not repeat it.
const REFUSAL = "This workspace has no model key yet, so its agents cannot answer. An Owner of the workspace adds one on its Model and spending tab.";

describe("one notice for a missing model key", () => {
  it("knows a reply that is only the refusal, and not one that says more", () => {
    expect(onlyNoKeyRefusal(REFUSAL)).toBe(true);
    expect(onlyNoKeyRefusal(`  ${REFUSAL}\n`)).toBe(true);
    expect(onlyNoKeyRefusal(`I looked at the code.\n\n${REFUSAL}`)).toBe(false);
    expect(onlyNoKeyRefusal("The workspace has no model key yet, so I wrote the notes by hand.")).toBe(false);
  });

  it("keeps only what failed from a run's line, and nothing from a line that is only the refusal", () => {
    expect(withoutNoKeyReason(`The run of the job "Wake job-test" failed. Ada could not work on "Task", because the model call was refused: ${REFUSAL}`)).toBe(
      'The run of the job "Wake job-test" failed.',
    );
    expect(withoutNoKeyReason(`The loop "Tidy. Then check" was stopped. ${REFUSAL}`)).toBe('The loop "Tidy. Then check" was stopped.');
    expect(withoutNoKeyReason(REFUSAL)).toBeNull();
  });
});
