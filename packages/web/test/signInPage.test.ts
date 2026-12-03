import { describe, expect, it } from "vitest";
import { checkedSignInPage } from "../src/signInPage";

// Security audit of 26 November 2026: a tab sent to a javascript: or data: address would run as the dashboard.
describe("the sign-in page a tab is sent to", () => {
  it("is taken only when it is an https address", () => {
    expect(checkedSignInPage("https://login.microsoftonline.com/common/oauth2/v2.0/authorize?x=1")).toContain("https://");
    expect(() => checkedSignInPage("javascript:fetch('/api/agents')")).toThrow(/not a secure web address/);
    expect(() => checkedSignInPage("data:text/html,<script>1</script>")).toThrow(/not a secure web address/);
    expect(() => checkedSignInPage("http://example.com/authorize")).toThrow(/not a secure web address/);
  });
});
