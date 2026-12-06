import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { INVITE_WORDS, MembersView } from "../src/Members";

// The owner's rule of 6 December 2026: each invited person starts alone. A first Owner invites a new person to
// Catervas Cloud itself, and a workspace takes only people who already signed in.
const group = { id: "grp_1", name: "Acme" } as never;
const people = { members: [{ personId: "p1", email: "ada@example.com", name: "Ada", role: "owner", since: 1, lastSeenAt: null, invitedBy: null }], invitations: [], you: { personId: "p1", role: "owner" } } as never;

describe("the Members tab where each invited person starts alone", () => {
  it("offers a first Owner the invitation to Catervas Cloud, and says a workspace takes only people who signed in", () => {
    const page = renderToStaticMarkup(createElement(MembersView, { group, people, cloudInvites: true, startsAlone: true }));
    expect(page).toContain(INVITE_WORDS.cloudTitle);
    expect(page).toContain(INVITE_WORDS.knownOnly);
  });

  it("offers an Owner who is not a first Owner only the workspace's form, and changes nothing on a person's own computer", () => {
    const owner = renderToStaticMarkup(createElement(MembersView, { group, people, startsAlone: true }));
    expect(owner).not.toContain(INVITE_WORDS.cloudTitle);
    expect(owner).toContain(INVITE_WORDS.knownOnly);
    const computer = renderToStaticMarkup(createElement(MembersView, { group, people }));
    expect(computer).not.toContain(INVITE_WORDS.cloudTitle);
    expect(computer).not.toContain(INVITE_WORDS.knownOnly);
  });
});
