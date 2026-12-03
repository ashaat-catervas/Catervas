import { describe, expect, it } from "vitest";
import {
  blankBook,
  bookProblem,
  changeFieldType,
  coerceValue,
  displayValue,
  namesProblem,
  parseBook,
  parseDate,
  visibleRecords,
  type Field,
  type Table,
} from "../src/table.js";

const text: Field = { id: "f1", name: "Name", type: "text" };
const cost: Field = { id: "f2", name: "Cost", type: "number" };
const done: Field = { id: "f3", name: "Done", type: "checkbox" };
const kind: Field = { id: "f4", name: "Kind", type: "singleSelect", choices: [{ id: "c1", name: "Office" }, { id: "c2", name: "Travel" }] };
const tags: Field = { id: "f5", name: "Tags", type: "multiSelect", choices: [{ id: "t1", name: "red" }] };

function table(records: Table["records"], view: Partial<Table["view"]> = {}): Table {
  return {
    id: "tbl",
    name: "T",
    fields: [text, cost, done, kind, tags],
    records,
    view: { sorts: [], filters: [], hidden: [], widths: {}, ...view },
  };
}

describe("a new spreadsheet", () => {
  it("is one table with a name, notes and a status, and three empty records, and reads back as valid", () => {
    const book = blankBook();
    expect(book.tables).toHaveLength(1);
    expect(book.tables[0]!.fields.map((field) => [field.name, field.type])).toEqual([
      ["Name", "text"],
      ["Notes", "longText"],
      ["Status", "singleSelect"],
    ]);
    expect(book.tables[0]!.records).toHaveLength(3);
    expect(parseBook(JSON.parse(JSON.stringify(book)))).toEqual(book);
  });

  it("refuses content that is not tables, such as a spreadsheet saved cell by cell", () => {
    expect(parseBook({ id: "x", sheetOrder: ["s1"], sheets: {} })).toBeNull();
    expect(parseBook({ kind: "tables", tables: [] })).toBeNull();
  });
});

describe("putting a value into a field", () => {
  it("turns typed or pasted text into the field's type", () => {
    expect(coerceValue(cost, "1,234.5")).toMatchObject({ ok: true, value: 1234.5 });
    expect(coerceValue(cost, "$12")).toMatchObject({ ok: true, value: 12 });
    expect(coerceValue(cost, "lots")).toMatchObject({ ok: false });
    expect(coerceValue(done, "yes")).toMatchObject({ ok: true, value: true });
    expect(coerceValue(done, "no")).toMatchObject({ ok: true, value: undefined });
    expect(coerceValue(text, "two\nlines")).toMatchObject({ ok: true, value: "two lines" });
    expect(coerceValue(text, "")).toMatchObject({ ok: true, value: undefined });
  });

  it("picks a choice by name, ignoring case, and adds one that does not exist", () => {
    expect(coerceValue(kind, "travel")).toMatchObject({ ok: true, value: "c2" });
    const added = coerceValue(kind, "Lodging");
    expect(added.ok && added.field.choices!.map((choice) => choice.name)).toEqual(["Office", "Travel", "Lodging"]);
    expect(coerceValue(kind, "Lodging", false)).toMatchObject({ ok: false });
    const many = coerceValue(tags, "red, blue, red");
    expect(many.ok && (many.value as string[]).length).toBe(2);
  });

  it("reads dates written in the usual ways and refuses ones that do not exist", () => {
    expect(parseDate("2026-11-14")).toBe("2026-11-14");
    expect(parseDate("14/11/2026")).toBe("2026-11-14");
    expect(parseDate("2026-02-30")).toBeNull();
    expect(parseDate("someday")).toBeNull();
  });
});

describe("what the owner sees", () => {
  const records: Table["records"] = [
    { id: "r1", cells: { f1: "Paper", f2: 12, f4: "c1" } },
    { id: "r2", cells: { f1: "Train", f2: 30, f3: true, f4: "c2" } },
    { id: "r3", cells: { f1: "Hotel" } },
    { id: "r4", cells: { f1: "Ink", f2: 5, f4: "c1" } },
  ];

  it("sorts with empty cells last in both directions", () => {
    const up = visibleRecords(table(records, { sorts: [{ fieldId: "f2", direction: "asc" }] }));
    expect(up.map((record) => record.id)).toEqual(["r4", "r1", "r2", "r3"]);
    const down = visibleRecords(table(records, { sorts: [{ fieldId: "f2", direction: "desc" }] }));
    expect(down.map((record) => record.id)).toEqual(["r2", "r1", "r4", "r3"]);
  });

  it("filters, with every condition having to hold, and searches what is shown", () => {
    const office = visibleRecords(
      table(records, {
        filters: [
          { id: "a", fieldId: "f4", op: "is", value: "Office" },
          { id: "b", fieldId: "f2", op: "gt", value: "6" },
        ],
      }),
    );
    expect(office.map((record) => record.id)).toEqual(["r1"]);
    expect(visibleRecords(table(records, { filters: [{ id: "a", fieldId: "f2", op: "isEmpty", value: "" }] })).map((r) => r.id)).toEqual(["r3"]);
    expect(visibleRecords(table(records, { filters: [{ id: "a", fieldId: "f3", op: "is", value: "true" }] })).map((r) => r.id)).toEqual(["r2"]);
    expect(visibleRecords(table(records), "trav").map((record) => record.id)).toEqual(["r2"]);
    // A hidden field is not searched.
    expect(visibleRecords(table(records, { hidden: ["f4"] }), "trav")).toEqual([]);
  });
});

describe("changing a field's type", () => {
  it("carries each value over where it fits and empties the rest", () => {
    const before = table([
      { id: "r1", cells: { f1: "12" } },
      { id: "r2", cells: { f1: "soon" } },
    ]);
    const after = changeFieldType(before, "f1", "number");
    expect(after.fields[0]).toMatchObject({ id: "f1", name: "Name", type: "number" });
    expect(after.records.map((record) => record.cells.f1)).toEqual([12, undefined]);
    const select = changeFieldType(before, "f1", "singleSelect");
    expect(select.fields[0]!.choices!.map((choice) => choice.name)).toEqual(["12", "soon"]);
    expect(displayValue(select.fields[0]!, select.records[1]!.cells.f1)).toBe("soon");
  });
});

describe("a spreadsheet that could not be saved", () => {
  it("refuses more text in a URL or an email than a cell can hold", () => {
    const link: Field = { id: "f6", name: "Link", type: "url" };
    const mail: Field = { id: "f7", name: "Mail", type: "email" };
    const long = "a".repeat(100_001);
    expect(coerceValue(link, long)).toMatchObject({ ok: false, reason: expect.stringMatching(/too much text for "Link"/) });
    expect(coerceValue(mail, long)).toMatchObject({ ok: false, reason: expect.stringMatching(/too much text for "Mail"/) });
    expect(coerceValue(link, " https://example.com ")).toMatchObject({ ok: true, value: "https://example.com" });
  });

  it("says which name is missing, before anything is sent to be saved", () => {
    const book = blankBook(["Tasks"]);
    expect(namesProblem(book)).toBeNull();
    const status = book.tables[0]!.fields[2]!;
    status.choices![0]!.name = "   ";
    expect(namesProblem(book)).toBe('A choice of "Status" has no name. Give it one.');
    status.choices![0]!.name = "Todo";
    status.name = "";
    expect(namesProblem(book)).toBe('A field of "Tasks" has no name. Give it one.');
    status.name = "Status";
    book.tables[0]!.name = "x".repeat(121);
    expect(namesProblem(book)).toMatch(/A table has a name longer than 120 characters/);
  });

  it("explains a refusal in words that say what to change", () => {
    const book = blankBook(["Tasks"]);
    expect(bookProblem(book)).toBeNull();
    expect(bookProblem({ sheets: {} })).toBe("That is not a spreadsheet.");
    const named = structuredClone(book);
    named.tables[0]!.fields[2]!.choices![1]!.name = "";
    expect(bookProblem(named)).toBe('A choice of "Status" in "Tasks" has no name. Give it one.');
    const long = structuredClone(book);
    long.tables[0]!.records[0]!.cells[long.tables[0]!.fields[0]!.id] = "a".repeat(100_001);
    expect(bookProblem(long)).toBe('A cell in "Tasks" holds more than 100,000 characters. Shorten it.');
  });
});
