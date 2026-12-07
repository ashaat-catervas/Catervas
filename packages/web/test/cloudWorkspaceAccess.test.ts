import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CLOUD_ACCESS_PANEL_WORDS, CloudWorkspaceAccess } from "../src/Groups";

// On 6 December 2026 the owner tried to add a connector on a new workspace's page in the cloud, and Catervas answered
// "This is not offered by Catervas in the cloud yet": the page showed the computer's shared shelf.
const group = { id: "grp_1", name: "Acme" } as never;

describe("a workspace's connectors in the cloud", () => {
  it("leads to each agent's own connectors and to the Library, not to a shelf the cloud does not have", () => {
    const page = renderToStaticMarkup(createElement(CloudWorkspaceAccess, { group, members: [{ id: "ag_1", name: "Gus" }] as never, owner: true }));
    expect(page).toContain("each agent has its own connectors and its own sign-ins");
    expect(page).toContain("Connectors of Gus");
    expect(page).toContain("Open the Library");
    // The workspace's GitHub sign-in sits in place, with the GitHub logo (owner, 7 December 2026); before, the Access
    // tab showed the computer's GitHub form, which said that GitHub sign-in was not set up.
    expect(page).toContain("Sign in to GitHub");
    expect(page).not.toContain("not set up for this installation");
  });

  it("asks for an agent first in a workspace that has none", () => {
    const page = renderToStaticMarkup(createElement(CloudWorkspaceAccess, { group, members: [], owner: true }));
    expect(page).toContain(CLOUD_ACCESS_PANEL_WORDS.noAgents);
  });
});
