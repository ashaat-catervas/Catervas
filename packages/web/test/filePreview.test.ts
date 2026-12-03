import { describe, expect, it } from "vitest";
import { fitScale, previewOf } from "../src/filePreview";

// Since 2026-11-25 a card on the Sheets and slides screen shows what the file looks like from outside.
describe("what a file looks like from outside", () => {
  const fields = ["Name", "Email", "Status", "Paid", "Seats", "Notes", "Hidden"].map((name, index) => ({
    id: `f${index}`,
    name,
    type: name === "Paid" ? "checkbox" : name === "Status" ? "singleSelect" : name === "Seats" ? "number" : "text",
    ...(name === "Status" && { choices: [{ id: "c1", name: "Active" }] }),
  }));
  const book = (records: { id: string; cells: Record<string, unknown> }[], hidden: string[] = []) => ({
    kind: "tables",
    tables: [{ id: "t1", name: "Table 1", fields, records, view: { sorts: [], filters: [], hidden, widths: {} } }],
  });

  it("shows the top left five by five of a spreadsheet: the field names, then the first four records", () => {
    const records = Array.from({ length: 6 }, (_, index) => ({ id: `r${index}`, cells: { f0: `Row ${index}`, f2: "c1", f3: true, f4: 3 } }));
    const preview = previewOf(book(records));
    expect(preview).toEqual({
      kind: "sheet",
      columns: ["Name", "Email", "Status", "Paid", "Seats"],
      rows: [0, 1, 2, 3].map((index) => [`Row ${index}`, "", "Active", "✓", "3"]),
    });
  });

  it("leaves out hidden fields and fills a new spreadsheet with empty rows", () => {
    const preview = previewOf(book([], ["f1"]));
    expect(preview.kind === "sheet" && preview.columns).toEqual(["Name", "Status", "Paid", "Seats", "Notes"]);
    expect(preview.kind === "sheet" && preview.rows).toEqual(Array.from({ length: 4 }, () => ["", "", "", "", ""]));
  });

  it("shows the first page of slides or a creative, and nothing for what it cannot read", () => {
    const page = { id: "p1", background: "#FFFFFF", pieces: [] };
    expect(previewOf({ as: "slides", size: { w: 1920, h: 1080 }, colours: [], pages: [page, { ...page, id: "p2" }] })).toEqual({
      kind: "design",
      page,
      size: { w: 1920, h: 1080 },
    });
    expect(previewOf(null)).toEqual({ kind: "none" });
    expect(previewOf({ cells: {} })).toEqual({ kind: "none" });
  });

  it("fits a page whole inside its box", () => {
    expect(fitScale({ w: 1920, h: 1080 }, { width: 192, height: 200 })).toBeCloseTo(0.1);
    expect(fitScale({ w: 1080, h: 1920 }, { width: 400, height: 96 })).toBeCloseTo(0.05);
    expect(fitScale({ w: 1080, h: 1080 }, { width: 0, height: 100 })).toBe(0);
  });
});
