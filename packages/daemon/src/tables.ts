import {
  blankTable,
  changeFieldType,
  coerceValue,
  FIELD_TYPE_HELP,
  FieldType,
  plainValue,
  replaceField,
  TABLE_LIMITS,
  tableId,
  type CellValue,
  type Field,
  type Table,
  type TableBook,
  type TableRecord,
} from "@catervas/core";
import { CatervasError } from "./errors.js";

/**
 * What agents do with a workspace's spreadsheet. An agent names tables and
 * fields by their names, as a person would, and records by their ids; values
 * are given and returned as plain text, numbers, true or false, and choice
 * names. Each function returns a new spreadsheet and leaves the one given alone.
 */

/** A field as an agent is told about it. */
export interface FieldInfo {
  name: string;
  type: FieldType;
  holds: string;
  choices?: string[];
}

/** A record as an agent reads it: its id and its values by field name. Empty cells are left out. */
export interface RecordInfo {
  id: string;
  fields: Record<string, string | number | boolean | string[]>;
}

export interface TableRead {
  table: string;
  tables: string[];
  fields: FieldInfo[];
  records: RecordInfo[];
  /** How many records the table has in all, and where this page of them begins. */
  total: number;
  offset: number;
}

function fieldInfo(field: Field): FieldInfo {
  return {
    name: field.name,
    type: field.type,
    holds: FIELD_TYPE_HELP[field.type],
    ...(field.choices && { choices: field.choices.map((choice) => choice.name) }),
  };
}

function recordInfo(table: Table, record: TableRecord): RecordInfo {
  const fields: RecordInfo["fields"] = {};
  for (const field of table.fields) {
    const value = plainValue(field, record.cells[field.id]);
    if (value === null || value === false || (Array.isArray(value) && value.length === 0)) continue;
    fields[field.name] = value;
  }
  return { id: record.id, fields };
}

/** Find a table by its name or id, or the first table when none is named. */
function tableIndex(book: TableBook, name?: string): number {
  if (name === undefined || name.trim() === "") return 0;
  const wanted = name.trim().toLowerCase();
  const index = book.tables.findIndex((table) => table.id === name || table.name.toLowerCase() === wanted);
  if (index < 0) {
    throw new CatervasError(404, `There is no table called "${name}". The tables are: ${book.tables.map((t) => t.name).join(", ")}.`);
  }
  return index;
}

function fieldByName(table: Table, name: string): Field {
  const wanted = name.trim().toLowerCase();
  const field = table.fields.find((each) => each.id === name || each.name.toLowerCase() === wanted);
  if (!field) {
    throw new CatervasError(400, `"${table.name}" has no field called "${name}". Its fields are: ${table.fields.map((f) => f.name).join(", ")}.`);
  }
  return field;
}

function withTable(book: TableBook, index: number, table: Table): TableBook {
  return { ...book, tables: book.tables.map((each, i) => (i === index ? table : each)) };
}

function cleanName(name: unknown, what: string): string {
  if (typeof name !== "string" || name.trim() === "") throw new CatervasError(400, `The ${what} needs a name.`);
  const trimmed = name.trim();
  if (trimmed.length > TABLE_LIMITS.name) throw new CatervasError(400, `That ${what} name is too long.`);
  return trimmed;
}

/** Put an agent's values, given by field name, into a record's cells. */
function applyValues(table: Table, cells: Record<string, CellValue>, values: unknown): { table: Table; cells: Record<string, CellValue> } {
  if (typeof values !== "object" || values === null || Array.isArray(values)) {
    throw new CatervasError(400, "A record's values are given as an object of field names and values.");
  }
  let current = table;
  const next = { ...cells };
  for (const [name, raw] of Object.entries(values as Record<string, unknown>)) {
    const field = fieldByName(current, name);
    const coerced = coerceValue(field, raw, true);
    if (!coerced.ok) throw new CatervasError(400, coerced.reason);
    if (coerced.field !== field) current = replaceField(current, coerced.field);
    if (coerced.value === undefined) delete next[field.id];
    else next[field.id] = coerced.value;
  }
  return { table: current, cells: next };
}

export function readTable(book: TableBook, name?: string, offset = 0, limit = 200): TableRead {
  const table = book.tables[tableIndex(book, name)]!;
  const start = Math.max(0, Math.floor(offset));
  const count = Math.min(Math.max(1, Math.floor(limit)), 1000);
  return {
    table: table.name,
    tables: book.tables.map((each) => each.name),
    fields: table.fields.map(fieldInfo),
    records: table.records.slice(start, start + count).map((record) => recordInfo(table, record)),
    total: table.records.length,
    offset: start,
  };
}

export function addRecords(book: TableBook, name: string | undefined, values: unknown[]): { book: TableBook; ids: string[] } {
  const index = tableIndex(book, name);
  let table = book.tables[index]!;
  if (table.records.length + values.length > TABLE_LIMITS.records) {
    throw new CatervasError(400, `A table can hold up to ${TABLE_LIMITS.records} records.`);
  }
  const ids: string[] = [];
  const added: TableRecord[] = [];
  for (const each of values) {
    const applied = applyValues(table, {}, each);
    table = applied.table;
    const record = { id: tableId("rec"), cells: applied.cells };
    added.push(record);
    ids.push(record.id);
  }
  return { book: withTable(book, index, { ...table, records: [...table.records, ...added] }), ids };
}

export function updateRecords(book: TableBook, name: string | undefined, changes: unknown[]): TableBook {
  const index = tableIndex(book, name);
  let table = book.tables[index]!;
  const records = [...table.records];
  for (const change of changes) {
    const { id, fields } = (change ?? {}) as { id?: unknown; fields?: unknown };
    const at = records.findIndex((record) => record.id === id);
    if (typeof id !== "string" || at < 0) throw new CatervasError(404, `"${table.name}" has no record with the id "${String(id)}".`);
    const applied = applyValues(table, records[at]!.cells, fields);
    table = applied.table;
    records[at] = { ...records[at]!, cells: applied.cells };
  }
  return withTable(book, index, { ...table, records });
}

export function deleteRecords(book: TableBook, name: string | undefined, ids: string[]): { book: TableBook; deleted: number } {
  const index = tableIndex(book, name);
  const table = book.tables[index]!;
  const missing = ids.filter((id) => !table.records.some((record) => record.id === id));
  if (missing.length > 0) throw new CatervasError(404, `"${table.name}" has no record with the id "${missing[0]}".`);
  const gone = new Set(ids);
  const records = table.records.filter((record) => !gone.has(record.id));
  return { book: withTable(book, index, { ...table, records }), deleted: table.records.length - records.length };
}

function parseType(type: unknown): FieldType {
  const parsed = FieldType.safeParse(type);
  if (!parsed.success) throw new CatervasError(400, `A field's type is one of: ${FieldType.options.join(", ")}.`);
  return parsed.data;
}

function choicesFrom(value: unknown): { id: string; name: string }[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((each) => typeof each !== "string" || each.trim() === "")) {
    throw new CatervasError(400, '"choices" is a list of names.');
  }
  return [...new Set((value as string[]).map((each) => each.trim()))].map((choice) => ({ id: tableId("cho"), name: choice }));
}

export function addField(book: TableBook, name: string | undefined, spec: { name?: unknown; type?: unknown; choices?: unknown }): TableBook {
  const index = tableIndex(book, name);
  const table = book.tables[index]!;
  const fieldName = cleanName(spec.name, "field");
  if (table.fields.some((field) => field.name.toLowerCase() === fieldName.toLowerCase())) {
    throw new CatervasError(409, `"${table.name}" already has a field called "${fieldName}".`);
  }
  if (table.fields.length >= TABLE_LIMITS.fields) throw new CatervasError(400, `A table can have up to ${TABLE_LIMITS.fields} fields.`);
  const type = spec.type === undefined ? "text" : parseType(spec.type);
  const field: Field = { id: tableId("fld"), name: fieldName, type };
  if (type === "singleSelect" || type === "multiSelect") field.choices = choicesFrom(spec.choices) ?? [];
  return withTable(book, index, { ...table, fields: [...table.fields, field] });
}

export function changeField(
  book: TableBook,
  name: string | undefined,
  fieldName: string,
  spec: { name?: unknown; type?: unknown; choices?: unknown },
): TableBook {
  const index = tableIndex(book, name);
  let table = book.tables[index]!;
  const field = fieldByName(table, fieldName);
  if (spec.type !== undefined) table = changeFieldType(table, field.id, parseType(spec.type));
  let current = table.fields.find((each) => each.id === field.id)!;
  if (spec.name !== undefined) {
    const renamed = cleanName(spec.name, "field");
    if (table.fields.some((each) => each.id !== field.id && each.name.toLowerCase() === renamed.toLowerCase())) {
      throw new CatervasError(409, `"${table.name}" already has a field called "${renamed}".`);
    }
    current = { ...current, name: renamed };
  }
  if (spec.choices !== undefined) {
    if (current.type !== "singleSelect" && current.type !== "multiSelect") {
      throw new CatervasError(400, `"${current.name}" is not a select field, so it has no choices.`);
    }
    // Choices that keep their name keep their id, so records holding them keep them.
    const names = choicesFrom(spec.choices)!;
    current = {
      ...current,
      choices: names.map((choice) => current.choices?.find((old) => old.name.toLowerCase() === choice.name.toLowerCase()) ?? choice),
    };
  }
  return withTable(book, index, replaceField(table, current));
}

export function addTable(book: TableBook, name: unknown): TableBook {
  const tableName = cleanName(name, "table");
  if (book.tables.length >= TABLE_LIMITS.tables) throw new CatervasError(400, `A spreadsheet can have up to ${TABLE_LIMITS.tables} tables.`);
  if (book.tables.some((table) => table.name.toLowerCase() === tableName.toLowerCase())) {
    throw new CatervasError(409, `There is already a table called "${tableName}".`);
  }
    // An agent's new table starts with its fields and no empty records to fill.
  return { ...book, tables: [...book.tables, { ...blankTable(tableName), records: [] }] };
}
