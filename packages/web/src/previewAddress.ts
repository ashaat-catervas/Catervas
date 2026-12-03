/**
 * The address to open an agent's preview at: its port under the host name the dashboard is not using. A browser sends
 * a site's cookies to every port of the same host name, so a preview opened under the dashboard's own host name would
 * be sent the dashboard's sign-in cookie (security audit of 26 November 2026). 127.0.0.1 and localhost are the same
 * computer to the preview, but two sites to the browser.
 */
export function previewAddress(port: number, dashboardHost: string): string {
  const host = dashboardHost === "localhost" ? "127.0.0.1" : "localhost";
  return `http://${host}:${port}`;
}
