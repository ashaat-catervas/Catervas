/**
 * The sign-in page a tab may be sent to: https: only, or the address is refused. A connector's server publishes the
 * page, and a tab sent to a javascript: or data: address would run as the dashboard itself (security audit of
 * 26 November 2026). Throws a sentence for the person.
 */
export function checkedSignInPage(url: string): string {
  let protocol: string;
  try {
    protocol = new URL(url).protocol;
  } catch {
    protocol = "";
  }
  if (protocol !== "https:") throw new Error("This sign-in page is not a secure web address, so Catervas did not open it.");
  return url;
}
