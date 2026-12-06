import { describe, expect, it } from "vitest";
import { dollars, monthName } from "../src/MonthSpending";

describe("a workspace's model use, in words", () => {
  it("writes an amount as an invoice does, and a month in full", () => {
    expect(dollars(4.125)).toBe("$4.13");
    expect(dollars(0)).toBe("$0.00");
    expect(dollars(0.004)).toBe("under $0.01");
    expect(monthName("2026-12")).toMatch(/2026/);
  });
});
