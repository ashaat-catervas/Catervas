import { describe, expect, it } from "vitest";
import { blankTable, changeFieldType, coerceValue, readNumber, webAddress, type Field, type Table } from "../src/index.js";

const field = (type: Field["type"], extra: Partial<Field> = {}): Field => ({ id: "fld_x", name: "X", type, ...extra });

describe("reading a number as people write it", () => {
  it("takes a comma between thousands, and a comma or a point for the decimals", () => {
    expect(readNumber("1,234")).toBe(1234);
    expect(readNumber("1,234,567.5")).toBe(1234567.5);
    expect(readNumber("3,5")).toBe(3.5);
    expect(readNumber("12,50")).toBe(12.5);
    expect(readNumber("1.234,56")).toBe(1234.56);
    expect(readNumber("€ 1 200")).toBe(1200);
    expect(readNumber("-$3.25")).toBe(-3.25);
    expect(readNumber("1e3")).toBe(1000);
  });

  it("calls a number that could be read two ways unclear, and refuses what is not a decimal number", () => {
    expect(readNumber("3,5,6")).toBe("unclear");
    expect(readNumber("1,2345")).toBe("unclear");
    expect(readNumber("0x10")).toBeNull();
    expect(readNumber("Infinity")).toBeNull();
    expect(readNumber("1e999")).toBeNull();
    expect(readNumber("abc")).toBeNull();
    expect(coerceValue(field("number"), "3,5,6")).toMatchObject({ ok: false, reason: expect.stringMatching(/more than one way/) });
  });
});

describe("web addresses and emails", () => {
  it("take ordinary web addresses, and give the address a link goes to", () => {
    expect(webAddress("example.com")).toBe("https://example.com/");
    expect(webAddress("http://localhost:3000/x")).toBe("http://localhost:3000/x");
    expect(webAddress("https://catervas.com/guide?a=1")).toBe("https://catervas.com/guide?a=1");
  });

  it("refuse anything that is not a web address", () => {
    for (const text of ["javascript:alert(1)", "JavaScript:alert(1)", "file:///etc/passwd", "ftp://example.com", "data:text/html,hi", "not a url", "intranet", "mailto:a@b.co"]) {
      expect(webAddress(text), text).toBeNull();
      expect(coerceValue(field("url"), text).ok, text).toBe(false);
    }
  });

  it("take a well-formed email address and refuse others", () => {
    expect(coerceValue(field("email"), "ada@example.com")).toMatchObject({ ok: true, value: "ada@example.com" });
    for (const text of ["ada", "ada@", "@example.com", "ada@example", "a b@example.com", "javascript:alert(1)@x.com"]) {
      expect(coerceValue(field("email"), text).ok, text).toBe(false);
    }
  });
});

describe("choices", () => {
  it("refuse a comma in a new choice's name", () => {
    expect(coerceValue(field("singleSelect", { choices: [] }), "Red, Blue")).toMatchObject({ ok: false, reason: expect.stringMatching(/comma/) });
  });

  it("keep the first choice when several choices become one", () => {
    const table: Table = {
      ...blankTable("T"),
      fields: [
        { id: "fld_name", name: "Name", type: "text" },
        { id: "fld_tags", name: "Tags", type: "multiSelect", choices: [{ id: "c1", name: "Red" }, { id: "c2", name: "Blue" }] },
      ],
      records: [{ id: "r1", cells: { fld_name: "One", fld_tags: ["c2", "c1"] } }],
    };
    const changed = changeFieldType(table, "fld_tags", "singleSelect");
    const tags = changed.fields.find((each) => each.id === "fld_tags")!;
    const kept = tags.choices!.find((choice) => choice.id === changed.records[0]!.cells.fld_tags);
    expect(kept?.name).toBe("Blue");
    expect(tags.choices!.some((choice) => choice.name.includes(","))).toBe(false);
  });
});
