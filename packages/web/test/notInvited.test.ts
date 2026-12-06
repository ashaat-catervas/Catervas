import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NotInvited } from "../src/App";
import { NOT_INVITED_WORDS, SIGN_OUT_ADDRESS } from "../src/cloudWords";
import { waitlistFrom } from "../src/store";

// Until 6 December 2026 a person whom the cloud's gate refused saw "Catervas is not answering".
describe("the page for a person who was not invited", () => {
  it("takes the gate's refusal and only a web address as the waitlist", () => {
    expect(waitlistFrom({ notInvited: true, waitlist: "https://example.com/waitlist" })).toEqual({ waitlist: "https://example.com/waitlist" });
    expect(waitlistFrom({ notInvited: true })).toEqual({ waitlist: null });
    expect(waitlistFrom({ notInvited: true, waitlist: "javascript:alert(1)" })).toEqual({ waitlist: null });
    expect(waitlistFrom({ notInvited: true, waitlist: "http://example.com" })).toEqual({ waitlist: null });
    expect(waitlistFrom({ signedOut: true } as never)).toBeNull();
    expect(waitlistFrom(undefined)).toBeNull();
  });

  it("says plainly that the cloud is for invited people, links to the waitlist and lets the person sign in again", () => {
    const page = renderToStaticMarkup(createElement(NotInvited, { waitlist: "https://example.com/waitlist" }));
    expect(page).toContain(NOT_INVITED_WORDS.title);
    expect(page).toContain('href="https://example.com/waitlist"');
    expect(page).toContain(`href="${SIGN_OUT_ADDRESS}"`);
    expect(page).not.toContain("not answering");
    const without = renderToStaticMarkup(createElement(NotInvited, { waitlist: null }));
    expect(without).not.toContain(NOT_INVITED_WORDS.waitlist);
  });
});
