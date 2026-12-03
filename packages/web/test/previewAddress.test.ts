import { describe, expect, it } from "vitest";
import { previewAddress } from "../src/previewAddress";

// Security audit of 26 November 2026: an agent's preview must not be sent the dashboard's sign-in cookie.
describe("the address of an agent's preview", () => {
  it("uses the host name the dashboard is not using, so the browser sends the preview none of the dashboard's cookies", () => {
    expect(previewAddress(3000, "127.0.0.1")).toBe("http://localhost:3000");
    expect(previewAddress(3000, "localhost")).toBe("http://127.0.0.1:3000");
    expect(previewAddress(5173, "[::1]")).toBe("http://localhost:5173");
  });
});
