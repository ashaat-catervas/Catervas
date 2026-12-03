import { describe, expect, it } from "vitest";
import { blankTable, displayValue, type Table } from "@catervas/core";
import { retryAfter } from "../src/saveRetry.js";
import { choicesProblem, pasteInto, removeField, saveField, withCell } from "../src/tableEdit.js";

function start(): Table {
  const table = blankTable("Tasks");
  // Make a number field to paste into, after Name, Notes and Status.
  return saveField(table, null, { name: "Hours", type: "number", choices: [] });
}

describe("pasting from a spreadsheet", () => {
  it("fills cells right and down from where the cursor is, and adds records past the end", () => {
    const table = start();
    const rows = table.records.map((record) => record.id);
    const fields = table.fields.map((field) => field.id);
    const text = "Write brief\tFirst draft\tDone\t2\r\nReview\t\tIn review\t1.5\r\nShip\tGo live\tTodo\tlots\r\nCelebrate\n";
    const result = pasteInto(table, rows, fields, { row: 1, col: 0 }, text);
    // Three records existed; pasting four rows from the second one adds two.
    expect(result.added).toHaveLength(2);
    expect(result.table.records).toHaveLength(5);
    const status = result.table.fields[2]!;
    // A choice that did not exist was added to the field.
    expect(status.choices!.map((choice) => choice.name)).toEqual(["Todo", "In progress", "Done", "In review"]);
    const second = result.table.records[1]!;
    expect(second.cells[fields[0]!]).toBe("Write brief");
    expect(displayValue(status, second.cells[status.id])).toBe("Done");
    expect(second.cells[fields[3]!]).toBe(2);
    // "lots" is not a number: that cell is left as it was and the person is told why.
    expect(result.table.records[3]!.cells[fields[3]!]).toBeUndefined();
    expect(result.problem).toMatch(/not a number/);
    expect(result.table.records[4]!.cells[fields[0]!]).toBe("Celebrate");
  });

  it("leaves out cells that run past the last field", () => {
    const table = start();
    const result = pasteInto(table, table.records.map((r) => r.id), table.fields.map((f) => f.id), { row: 0, col: 3 }, "4\t5\t6");
    expect(result.table.records[0]!.cells[table.fields[3]!.id]).toBe(4);
    expect(result.problem).toBeNull();
  });
});

describe("changing fields from the editor", () => {
  it("inserts a new field where asked", () => {
    const table = saveField(start(), null, { name: "Owner", type: "text", choices: [] }, 1);
    expect(table.fields.map((field) => field.name)).toEqual(["Name", "Owner", "Notes", "Status", "Hours"]);
  });

  it("keeps values whose choice was kept and empties those whose choice was removed", () => {
    let table = start();
    const status = table.fields[2]!;
    const [todo, , done] = status.choices!;
    table = withCell(table, table.records[0]!.id, status, todo!.id);
    table = withCell(table, table.records[1]!.id, status, done!.id);
    const next = saveField(table, status.id, { name: "Stage", type: "singleSelect", choices: [{ ...todo!, name: "To do" }] });
    expect(next.fields[2]).toMatchObject({ name: "Stage", choices: [{ id: todo!.id, name: "To do" }] });
    expect(next.records[0]!.cells[status.id]).toBe(todo!.id);
    expect(next.records[1]!.cells[status.id]).toBeUndefined();
  });

  it("turns text into choices when a field becomes a select, matching the person's choices by name", () => {
    let table = start();
    const notes = table.fields[1]!;
    table = withCell(table, table.records[0]!.id, notes, "urgent");
    const next = saveField(table, notes.id, { name: "Notes", type: "singleSelect", choices: [{ id: "c-mine", name: "Urgent" }] });
    expect(next.records[0]!.cells[notes.id]).toBe("c-mine");
  });

  it("takes a field out with its values and the rules that used it", () => {
    let table = start();
    const hours = table.fields[3]!;
    table = withCell(table, table.records[0]!.id, hours, 3);
    table = { ...table, view: { ...table.view, sorts: [{ fieldId: hours.id, direction: "asc" }], hidden: [hours.id] } };
    const next = removeField(table, hours.id);
    expect(next.fields.map((field) => field.name)).toEqual(["Name", "Notes", "Status"]);
    expect(next.records[0]!.cells).toEqual({});
    expect(next.view.sorts).toEqual([]);
    expect(next.view.hidden).toEqual([]);
  });
});

describe("the choices of a select field", () => {
  it("are refused when one has no name, is too long or is there twice", () => {
    expect(choicesProblem([{ name: "Todo" }, { name: "Done" }])).toBeNull();
    expect(choicesProblem([{ name: "Todo" }, { name: "  " }])).toMatch(/has no name/);
    expect(choicesProblem([{ name: "x".repeat(121) }])).toMatch(/up to 120 characters/);
    expect(choicesProblem([{ name: "Todo" }, { name: " todo " }])).toBe('Two choices are called "todo".');
  });

  it("are made from the values when a text field becomes a select, so no value is emptied", () => {
    let table = saveField(blankTable("Tasks"), null, { name: "Priority", type: "text", choices: [] });
    const field = table.fields.at(-1)!;
    ["high", "low", "high"].forEach((value, index) => {
      table = withCell(table, table.records[index]!.id, field, value);
    });
    // The panel shows no choices for a field that was text, so it hands over an empty list.
    const next = saveField(table, field.id, { name: "Priority", type: "singleSelect", choices: [] });
    const changed = next.fields.at(-1)!;
    expect(changed.choices!.map((choice) => choice.name)).toEqual(["high", "low"]);
    expect(next.records.map((record) => displayValue(changed, record.cells[changed.id]))).toEqual(["high", "low", "high"]);
  });

  it("still follow the person's list when the field was a select already", () => {
    const table = blankTable("Tasks");
    const status = table.fields[2]!;
    const withValue = withCell(table, table.records[0]!.id, status, status.choices![0]!.id);
    const next = saveField(withValue, status.id, { name: "Status", type: "singleSelect", choices: status.choices!.slice(1) });
    expect(next.fields[2]!.choices!.map((choice) => choice.name)).toEqual(["In progress", "Done"]);
    expect(next.records[0]!.cells[status.id]).toBeUndefined();
  });
});

describe("a save that failed", () => {
  it("is not sent again when Catervas refused the content, and is tried again otherwise", () => {
    expect(retryAfter(400)).toBeNull();
    expect(retryAfter(413)).toBeNull();
    expect(retryAfter(null)).toBe(5000);
    expect(retryAfter(500)).toBe(5000);
    expect(retryAfter(429)).toBe(5000);
  });
});
