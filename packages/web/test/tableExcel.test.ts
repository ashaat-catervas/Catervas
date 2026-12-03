import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import type { Table, TableBook } from "@catervas/core";
import { columnName, EXCEL_CELL_LIMIT, excelDate, excelFile, excelFileName, sheetNames } from "../src/tableExcel";

function table(overrides: Partial<Table> = {}): Table {
  return {
    id: "tbl1",
    name: "Tasks",
    fields: [
      { id: "name", name: "Name", type: "text" },
      { id: "count", name: "Count", type: "number", precision: 2 },
      { id: "done", name: "Done", type: "checkbox" },
      { id: "due", name: "Due", type: "date" },
      { id: "status", name: "Status", type: "singleSelect", choices: [{ id: "c1", name: "Open" }, { id: "c2", name: "Closed" }] },
      { id: "tags", name: "Tags", type: "multiSelect", choices: [{ id: "t1", name: "Red" }, { id: "t2", name: "Blue" }] },
      { id: "notes", name: "Notes", type: "longText" },
    ],
    records: [
      { id: "r1", cells: { name: "Write <plan> & \"send\"", count: 3.5, done: true, due: "2026-11-26", status: "c2", tags: ["t1", "t2"], notes: "line one\nline two" } },
      { id: "r2", cells: { name: "=1+1", due: "not a date" } },
    ],
    view: { sorts: [], filters: [], hidden: [], widths: {} },
    ...overrides,
  };
}

function files(book: TableBook, openOn?: string): Record<string, string> {
  const unzipped = unzipSync(excelFile(book, openOn));
  return Object.fromEntries(Object.entries(unzipped).map(([path, bytes]) => [path, strFromU8(bytes)]));
}

describe("an Excel file from a spreadsheet", () => {
  it("holds the parts Excel needs, with one worksheet for each table", () => {
    const book: TableBook = { kind: "tables", tables: [table(), table({ id: "tbl2", name: "People" })] };
    const parts = files(book, "tbl2");
    expect(Object.keys(parts).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ]);
    expect(parts["xl/workbook.xml"]).toContain(`<sheet name="Tasks" sheetId="1" r:id="rId1"/><sheet name="People" sheetId="2" r:id="rId2"/>`);
    // The table open on the screen is the one Excel opens on.
    expect(parts["xl/workbook.xml"]).toContain(`activeTab="1"`);
    expect(parts["xl/worksheets/sheet2.xml"]).toContain(`tabSelected="1"`);
    expect(parts["xl/worksheets/sheet1.xml"]).not.toContain(`tabSelected`);
  });

  it("writes each cell as its kind: numbers, true or false, dates and text", () => {
    const sheet = files({ kind: "tables", tables: [table()] })["xl/worksheets/sheet1.xml"]!;
    // The field names, in bold.
    expect(sheet).toContain(`<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Name</t></is></c>`);
    expect(sheet).toContain(`<t xml:space="preserve">Write &lt;plan&gt; &amp; &quot;send&quot;</t>`);
    expect(sheet).toContain(`<c r="B2" s="6"><v>3.5</v></c>`);
    expect(sheet).toContain(`<c r="C2" t="b"><v>1</v></c>`);
    expect(sheet).toContain(`<c r="D2" s="2"><v>${excelDate("2026-11-26")}</v></c>`);
    expect(sheet).toContain(`<c r="E2" t="inlineStr"><is><t xml:space="preserve">Closed</t></is></c>`);
    expect(sheet).toContain(`<t xml:space="preserve">Red, Blue</t>`);
    expect(sheet).toContain(`<c r="G2" t="inlineStr" s="3"><is><t xml:space="preserve">line one\nline two</t></is></c>`);
    // An empty checkbox is false; text that looks like a formula stays text; a date that is not one stays as it was written.
    expect(sheet).toContain(`<c r="C3" t="b"><v>0</v></c>`);
    expect(sheet).toContain(`<c r="A3" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>`);
    expect(sheet).not.toContain(`<f>`);
    expect(sheet).toContain(`<c r="D3" t="inlineStr"><is><t xml:space="preserve">not a date</t></is></c>`);
    expect(sheet).not.toContain(`r="B3"`);
  });

  it("puts in every record and field, in the view's sort order, whatever is filtered or hidden", () => {
    const sorted = table({
      view: {
        sorts: [{ fieldId: "name", direction: "asc" }],
        filters: [{ id: "f1", fieldId: "done", op: "isNotEmpty", value: "" }],
        hidden: ["notes"],
        widths: {},
      },
    });
    const sheet = files({ kind: "tables", tables: [sorted] })["xl/worksheets/sheet1.xml"]!;
    expect(sheet.indexOf("=1+1")).toBeLessThan(sheet.indexOf("Write"));
    expect(sheet).toContain("line one");
  });

  it("leaves out characters XML refuses and cuts a cell at Excel's limit", () => {
    const long = table({ records: [{ id: "r1", cells: { name: `a\u0001b\ud800c`, notes: "x".repeat(EXCEL_CELL_LIMIT + 10) } }] });
    const sheet = files({ kind: "tables", tables: [long] })["xl/worksheets/sheet1.xml"]!;
    expect(sheet).toContain(`<t xml:space="preserve">abc</t>`);
    expect(sheet).toContain(`>${"x".repeat(EXCEL_CELL_LIMIT)}<`);
    expect(sheet).not.toContain("x".repeat(EXCEL_CELL_LIMIT + 1));
  });

  it("makes a large table quickly", () => {
    const fields = Array.from({ length: 20 }, (_, index) => ({ id: `f${index}`, name: `Field ${index}`, type: "text" as const }));
    const records = Array.from({ length: 20_000 }, (_, row) => ({
      id: `r${row}`,
      cells: Object.fromEntries(fields.map((field) => [field.id, `Value ${row}`])),
    }));
    const started = Date.now();
    const bytes = excelFile({ kind: "tables", tables: [{ id: "big", name: "Big", fields, records, view: { sorts: [], filters: [], hidden: [], widths: {} } }] });
    expect(bytes.length).toBeGreaterThan(1000);
    expect(Date.now() - started).toBeLessThan(10_000);
  });
});

describe("names in an Excel file", () => {
  it("gives every worksheet a name Excel accepts", () => {
    expect(sheetNames(["Plan: 2026/27 [draft]", "'Quoted'", "History", "A".repeat(40), "a".repeat(40), "Tasks", "TASKS"])).toEqual([
      "Plan 2026 27 draft",
      "Quoted",
      "History table",
      "A".repeat(31),
      `${"a".repeat(27)} (2)`,
      "Tasks",
      "TASKS (2)",
    ]);
  });

  it("names columns as Excel does", () => {
    expect([0, 25, 26, 51, 52, 99].map(columnName)).toEqual(["A", "Z", "AA", "AZ", "BA", "CV"]);
  });

  it("counts dates from 1900 as Excel does, and turns away what is not a date", () => {
    expect(excelDate("1900-03-01")).toBe(61);
    expect(excelDate("2026-01-01")).toBe(46023);
    expect(excelDate("1899-12-31")).toBeNull();
    expect(excelDate("1900-02-28")).toBeNull();
    expect(excelDate("2026-02-31")).toBeNull();
  });

  it("names the file after the spreadsheet", () => {
    expect(excelFileName("Budget: Q4/2026")).toBe("Budget Q4 2026.xlsx");
    expect(excelFileName("  ")).toBe("Spreadsheet.xlsx");
  });
});
