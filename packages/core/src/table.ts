import { z } from "zod";

/**
 * A workspace's spreadsheet, kept the way Airtable keeps a base: one or more
 * tables, each with named fields of a set type (the columns) and records (the
 * rows). Every field, record and choice has an id of its own, so a change made
 * by an agent never depends on where something happens to be on the screen.
 *
 * This file holds what a table is made of and the rules for putting a value
 * into a field. The daemon and the dashboard both use it, so they always agree.
 */

export const TABLE_LIMITS = {
  tables: 20,
  fields: 100,
  records: 50_000,
  choices: 200,
  name: 120,
  text: 100_000,
} as const;

export const FieldType = z.enum([
  "text",
  "longText",
  "number",
  "checkbox",
  "singleSelect",
  "multiSelect",
  "date",
  "url",
  "email",
]);
export type FieldType = z.infer<typeof FieldType>;

/** What each type is called, for people. */
export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: "Single line text",
  longText: "Long text",
  number: "Number",
  checkbox: "Checkbox",
  singleSelect: "Single select",
  multiSelect: "Multiple select",
  date: "Date",
  url: "URL",
  email: "Email",
};

/** What each type holds, in a sentence an agent can act on. */
export const FIELD_TYPE_HELP: Record<FieldType, string> = {
  text: "one line of text",
  longText: "text of any length, with line breaks",
  number: "a number",
  checkbox: "true or false",
  singleSelect: "one of a list of choices, given by its name",
  multiSelect: "any number of a list of choices, given as a list of names",
  date: "a date, written as YYYY-MM-DD",
  url: "a web address",
  email: "an email address",
};

const Id = z.string().min(1).max(64);
const Name = z.string().trim().min(1).max(TABLE_LIMITS.name);

export const Choice = z.object({ id: Id, name: Name });
export type Choice = z.infer<typeof Choice>;

export const Field = z.object({
  id: Id,
  name: Name,
  type: FieldType,
  /** For the two select types: the choices, in the order they are offered. */
  choices: z.array(Choice).max(TABLE_LIMITS.choices).optional(),
  /** For a number: how many places after the decimal point it shows. */
  precision: z.number().int().min(0).max(8).optional(),
});
export type Field = z.infer<typeof Field>;

/**
 * What a cell holds. Text, a URL, an email and a date are text (a date as
 * YYYY-MM-DD); a number is a number; a checkbox is true or false; a single
 * select holds its choice's id and a multiple select a list of choice ids.
 * An empty cell is left out of the record.
 */
export const CellValue = z.union([
  z.string().max(TABLE_LIMITS.text),
  z.number().finite(),
  z.boolean(),
  z.array(Id).max(TABLE_LIMITS.choices),
]);
export type CellValue = z.infer<typeof CellValue>;

export const TableRecord = z.object({
  id: Id,
  cells: z.record(Id, CellValue),
});
export type TableRecord = z.infer<typeof TableRecord>;

export const SortRule = z.object({ fieldId: Id, direction: z.enum(["asc", "desc"]) });
export type SortRule = z.infer<typeof SortRule>;

export const FilterOp = z.enum(["contains", "notContains", "is", "isNot", "isEmpty", "isNotEmpty", "gt", "lt"]);
export type FilterOp = z.infer<typeof FilterOp>;

export const FILTER_OP_LABEL: Record<FilterOp, string> = {
  contains: "contains",
  notContains: "does not contain",
  is: "is",
  isNot: "is not",
  isEmpty: "is empty",
  isNotEmpty: "is not empty",
  gt: "is greater than",
  lt: "is less than",
};

export const FilterRule = z.object({ id: Id, fieldId: Id, op: FilterOp, value: z.string().max(1000).default("") });
export type FilterRule = z.infer<typeof FilterRule>;

/** How the owner looks at a table: sorted, filtered, which fields are hidden, how wide each is. */
export const TableView = z.object({
  sorts: z.array(SortRule).max(10).default([]),
  filters: z.array(FilterRule).max(20).default([]),
  hidden: z.array(Id).max(TABLE_LIMITS.fields).default([]),
  widths: z.record(Id, z.number().int().min(60).max(1200)).default({}),
});
export type TableView = z.infer<typeof TableView>;

export const Table = z.object({
  id: Id,
  name: Name,
  /** The first field is the primary field: it names each record and never scrolls away. */
  fields: z.array(Field).min(1).max(TABLE_LIMITS.fields),
  records: z.array(TableRecord).max(TABLE_LIMITS.records),
  view: TableView.default({ sorts: [], filters: [], hidden: [], widths: {} }),
});
export type Table = z.infer<typeof Table>;

/** A whole spreadsheet. */
export const TableBook = z.object({
  kind: z.literal("tables"),
  tables: z.array(Table).min(1).max(TABLE_LIMITS.tables),
});
export type TableBook = z.infer<typeof TableBook>;

/** The spreadsheet, or null when the content is not one (for example a spreadsheet saved in an older form). */
export function parseBook(content: unknown): TableBook | null {
  const parsed = TableBook.safeParse(content);
  return parsed.success ? parsed.data : null;
}

/** Why a name cannot be kept, or null when it can. `what` says whose name it is, as in `The table "Tasks"`. */
function nameProblem(name: unknown, what: string): string | null {
  if (typeof name !== "string" || name.trim() === "") return `${what} has no name. Give it one.`;
  if (name.trim().length > TABLE_LIMITS.name) return `${what} has a name longer than ${TABLE_LIMITS.name} characters. Shorten it.`;
  return null;
}

/**
 * Why the names in a spreadsheet would stop it from being saved, or null when
 * they would not. It looks at the tables, their fields and their choices but
 * not at the records, so the editor can ask it before every change.
 */
export function namesProblem(book: TableBook): string | null {
  for (const table of book.tables) {
    const tableProblem = nameProblem(table.name, "A table");
    if (tableProblem) return tableProblem;
    for (const field of table.fields) {
      const fieldProblem = nameProblem(field.name, `A field of "${table.name}"`);
      if (fieldProblem) return fieldProblem;
      for (const choice of field.choices ?? []) {
        const choiceProblem = nameProblem(choice.name, `A choice of "${field.name}"`);
        if (choiceProblem) return choiceProblem;
      }
    }
  }
  return null;
}

/**
 * Why content is not a spreadsheet that can be saved, in words that say what
 * to change, or null when it can be saved.
 */
export function bookProblem(content: unknown): string | null {
  const parsed = TableBook.safeParse(content);
  if (parsed.success) return null;
  const tables = (content as { tables?: unknown } | null)?.tables;
  if ((content as { kind?: unknown } | null)?.kind !== "tables" || !Array.isArray(tables)) return "That is not a spreadsheet.";
  const issue = parsed.error.issues[0];
  const path = issue?.path ?? [];
  const table = typeof path[1] === "number" ? (tables[path[1]] as Partial<Table> | undefined) : undefined;
  const tableName = typeof table?.name === "string" && table.name.trim() !== "" ? `"${table.name.trim()}"` : "a table";
  if (path[0] === "tables" && path[2] === "fields" && typeof path[3] === "number") {
    const field = (table?.fields as Partial<Field>[] | undefined)?.[path[3]];
    if (path[4] === "choices" && path[6] === "name") {
      return nameProblem((field?.choices as { name?: unknown }[] | undefined)?.[path[5] as number]?.name, `A choice of "${String(field?.name ?? "")}" in ${tableName}`) ?? "That is not a spreadsheet.";
    }
    if (path[4] === "name") return nameProblem(field?.name, `A field of ${tableName}`) ?? "That is not a spreadsheet.";
  }
  if (path[0] === "tables" && path[2] === "name") return nameProblem(table?.name, "A table") ?? "That is not a spreadsheet.";
  if (path[0] === "tables" && path[2] === "records" && path[4] === "cells" && typeof path[3] === "number") {
    const cells = (table?.records as { cells?: Record<string, unknown> }[] | undefined)?.[path[3]]?.cells;
    const value = cells?.[String(path[5])];
    if (typeof value === "string" && value.length > TABLE_LIMITS.text) {
      return `A cell in ${tableName} holds more than ${TABLE_LIMITS.text.toLocaleString("en")} characters. Shorten it.`;
    }
  }
  return "That is not a spreadsheet.";
}

/** A new id, unique enough for one spreadsheet. */
export function tableId(prefix: string): string {
  const random =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 14)
      : Math.random().toString(36).slice(2, 16);
  return `${prefix}${random}`;
}

/** A table as a new one starts: a name, notes and a status, and three empty records to type into. */
export function blankTable(name: string): Table {
  const status: Field = {
    id: tableId("fld"),
    name: "Status",
    type: "singleSelect",
    choices: ["Todo", "In progress", "Done"].map((choice) => ({ id: tableId("cho"), name: choice })),
  };
  return {
    id: tableId("tbl"),
    name,
    fields: [
      { id: tableId("fld"), name: "Name", type: "text" },
      { id: tableId("fld"), name: "Notes", type: "longText" },
      status,
    ],
    records: [0, 1, 2].map(() => ({ id: tableId("rec"), cells: {} })),
    view: { sorts: [], filters: [], hidden: [], widths: {} },
  };
}

/** A new spreadsheet with one table, or one table for each name given. */
export function blankBook(names?: string[]): TableBook {
  const list = names && names.length > 0 ? names : ["Table 1"];
  return { kind: "tables", tables: list.map((name) => blankTable(name)) };
}

// ---- Values -----------------------------------------------------------------

/** Whether a cell counts as empty. */
export function isEmpty(value: CellValue | undefined): boolean {
  return value === undefined || value === "" || value === false || (Array.isArray(value) && value.length === 0);
}

function choiceName(field: Field, id: string): string | undefined {
  return field.choices?.find((choice) => choice.id === id)?.name;
}

/** A cell as text, as it is shown and copied. */
export function displayValue(field: Field, value: CellValue | undefined): string {
  if (value === undefined) return "";
  switch (field.type) {
    case "checkbox":
      return value === true ? "checked" : "";
    case "number":
      return typeof value === "number"
        ? field.precision === undefined
          ? String(value)
          : value.toFixed(field.precision)
        : String(value);
    case "singleSelect":
      return typeof value === "string" ? (choiceName(field, value) ?? "") : "";
    case "multiSelect":
      return Array.isArray(value) ? value.map((id) => choiceName(field, id)).filter(Boolean).join(", ") : "";
    default:
      return Array.isArray(value) ? value.join(", ") : String(value);
  }
}

/** A cell as an agent is given it: text, a number, true or false, a choice's name or a list of names. */
export function plainValue(field: Field, value: CellValue | undefined): string | number | boolean | string[] | null {
  if (value === undefined) return field.type === "checkbox" ? false : null;
  switch (field.type) {
    case "singleSelect":
      return typeof value === "string" ? (choiceName(field, value) ?? null) : null;
    case "multiSelect":
      return Array.isArray(value) ? value.map((id) => choiceName(field, id)).filter((name): name is string => !!name) : [];
    default:
      return value as string | number | boolean;
  }
}

/** The result of putting a value into a field: the value to keep, or why it does not fit. */
export type Coerced = { ok: true; value: CellValue | undefined; field: Field } | { ok: false; reason: string };

const TRUE_WORDS = new Set(["true", "yes", "y", "1", "checked", "x", "✓", "on"]);
const FALSE_WORDS = new Set(["false", "no", "n", "0", "", "unchecked", "off"]);

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** A date written in one of the usual ways, as YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null {
  const trimmed = text.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  const slashed = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(trimmed);
  let year: number;
  let month: number;
  let day: number;
  if (iso) {
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (slashed) {
    // Day first, as most of the world writes it; a first number above 12 can only be the day anyway.
    [day, month, year] = [Number(slashed[1]), Number(slashed[2]), Number(slashed[3])];
  } else {
    const parsed = Date.parse(trimmed);
    if (Number.isNaN(parsed)) return null;
    const date = new Date(parsed);
    [year, month, day] = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Find a choice by its name, ignoring case, or add it when `addChoices` allows. */
function choose(field: Field, name: string, addChoices: boolean): { field: Field; id: string } | string {
  const wanted = name.trim();
  const found = field.choices?.find((choice) => choice.name.toLowerCase() === wanted.toLowerCase());
  if (found) return { field, id: found.id };
  const byId = field.choices?.find((choice) => choice.id === wanted);
  if (byId) return { field, id: byId.id };
  if (!addChoices) return `"${wanted}" is not one of the choices of "${field.name}".`;
  if ((field.choices?.length ?? 0) >= TABLE_LIMITS.choices) return `"${field.name}" already has as many choices as it can hold.`;
  // A comma separates choices, in what is typed and pasted, so it cannot be part of one.
  if (wanted.includes(",")) return `A choice's name cannot hold a comma, because commas separate choices.`;
  const choice = { id: tableId("cho"), name: wanted.slice(0, TABLE_LIMITS.name) };
  return { field: { ...field, choices: [...(field.choices ?? []), choice] }, id: choice.id };
}

/**
 * Put a value into a field, turning it into the field's type: "12" into a
 * number, "yes" into a checked box, a choice's name into that choice. A
 * choice that does not exist yet is added when `addChoices` is true, and the
 * field that comes back then has it. Null or empty text empties the cell.
 */
export function coerceValue(field: Field, raw: unknown, addChoices = true): Coerced {
  if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "" && field.type !== "longText")) {
    return { ok: true, value: undefined, field };
  }
  const asText = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.join(", ") : String(raw);
  switch (field.type) {
    case "text":
    case "longText": {
      const text = field.type === "text" ? asText.replace(/\r?\n/g, " ") : asText;
      if (text.length > TABLE_LIMITS.text) return { ok: false, reason: `That is too much text for "${field.name}".` };
      return { ok: true, value: text === "" ? undefined : text, field };
    }
    case "url":
    case "email": {
      // The same limit as text: a longer value could never be saved.
      const text = asText.trim();
      if (text.length > TABLE_LIMITS.text) return { ok: false, reason: `That is too much text for "${field.name}".` };
      // Only a web address or a real email address is taken, so nothing else can be drawn as a link.
      if (field.type === "url" && webAddress(text) === null) {
        return { ok: false, reason: `"${text}" is not a web address. Write it as example.com or https://example.com.` };
      }
      if (field.type === "email" && !EMAIL.test(text)) {
        return { ok: false, reason: `"${text}" is not an email address. Write it as name@example.com.` };
      }
      return { ok: true, value: text, field };
    }
    case "number": {
      if (typeof raw === "number") return Number.isFinite(raw) ? { ok: true, value: raw, field } : { ok: false, reason: "That is not a number." };
      if (typeof raw === "boolean") return { ok: false, reason: `"${field.name}" holds numbers.` };
      const number = readNumber(asText);
      if (number === null) return { ok: false, reason: `"${asText}" is not a number, and "${field.name}" holds numbers.` };
      if (number === "unclear") {
        return { ok: false, reason: `"${asText}" could be read more than one way. Write it with a point for the decimals, such as 1234.5.` };
      }
      return { ok: true, value: number, field };
    }
    case "checkbox": {
      if (typeof raw === "boolean") return { ok: true, value: raw || undefined, field };
      const word = asText.trim().toLowerCase();
      if (TRUE_WORDS.has(word)) return { ok: true, value: true, field };
      if (FALSE_WORDS.has(word)) return { ok: true, value: undefined, field };
      return { ok: false, reason: `"${field.name}" is a checkbox; give true or false.` };
    }
    case "date": {
      const date = parseDate(asText);
      return date ? { ok: true, value: date, field } : { ok: false, reason: `"${asText}" is not a date; write it as YYYY-MM-DD.` };
    }
    case "singleSelect": {
      const result = choose(field, asText, addChoices);
      return typeof result === "string" ? { ok: false, reason: result } : { ok: true, value: result.id, field: result.field };
    }
    case "multiSelect": {
      const names = Array.isArray(raw) ? raw.map(String) : asText.split(",");
      let current = field;
      const ids: string[] = [];
      for (const name of names.map((each) => each.trim()).filter(Boolean)) {
        const result = choose(current, name, addChoices);
        if (typeof result === "string") return { ok: false, reason: result };
        current = result.field;
        if (!ids.includes(result.id)) ids.push(result.id);
      }
      return { ok: true, value: ids.length === 0 ? undefined : ids, field: current };
    }
  }
}

const EMAIL = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:.]{2,}$/;

/**
 * The address a link to a URL value goes to, or null when the value is not a
 * web address. Only ordinary web addresses count: "example.com" becomes
 * "https://example.com", and anything with another kind of address, such as
 * one beginning "javascript:", "file:" or "ftp:", is not one. Until 2026-11-17
 * any text was taken and drawn as a link, so only the browser stood between a
 * click and text written to run as code.
 */
export function webAddress(text: string): string | null {
  const value = text.trim();
  if (value === "" || /\s/.test(value)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  // A host with a dot, or the computer's own name.
  if (!/\./.test(url.hostname) && url.hostname !== "localhost") return null;
  return url.href;
}

/**
 * A number typed in the way people write them, or null when it is not a
 * number, or "unclear" when it could be read two ways. "1,234" and "1,234.5"
 * use commas between thousands; "3,5", "12,50" and "1.234,56" use a comma for
 * the decimals; a currency sign in front and spaces are left out. Until
 * 2026-11-17 every comma was simply dropped, so "3,5" became 35 and "1.234,56"
 * became 1.23456, and "0x10" was read as 16.
 */
export function readNumber(text: string): number | null | "unclear" {
  let value = text.trim().replace(/\s/g, "").replace(/^([+-]?)[$€£]/, "$1");
  if (value === "") return null;
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replace(/,/g, "");
  else if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(value)) value = value.replace(/\./g, "").replace(",", ".");
  else if (/^[+-]?\d+,\d{1,2}$/.test(value)) value = value.replace(",", ".");
  else if (value.includes(",")) return "unclear";
  // Only ordinary decimal numbers: no "0x10", "0b1", "Infinity" or "1e999".
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/** A table with one field replaced, and every record's value for it kept in step. */
export function replaceField(table: Table, field: Field): Table {
  return { ...table, fields: table.fields.map((each) => (each.id === field.id ? field : each)) };
}

/** Change a field to another type, carrying each record's value over as well as it goes. */
export function changeFieldType(table: Table, fieldId: string, type: FieldType): Table {
  const old = table.fields.find((field) => field.id === fieldId);
  if (!old || old.type === type) return table;
  let next: Field = { id: old.id, name: old.name, type };
  if (type === "singleSelect" || type === "multiSelect") next.choices = old.choices ?? [];
  const records = table.records.map((record) => {
    // From several choices to one, the first is kept, rather than all of them read as one new name.
    const text =
      old.type === "multiSelect" && type === "singleSelect"
        ? displayValue(old, Array.isArray(record.cells[fieldId]) ? (record.cells[fieldId] as string[]).slice(0, 1) : record.cells[fieldId])
        : displayValue(old, record.cells[fieldId]);
    const cells = { ...record.cells };
    delete cells[fieldId];
    if (text === "") return { ...record, cells };
    const coerced = coerceValue(next, text, true);
    if (coerced.ok) {
      next = coerced.field;
      if (coerced.value !== undefined) cells[fieldId] = coerced.value;
    }
    return { ...record, cells };
  });
  return { ...replaceField(table, next), records };
}

// ---- What the owner sees ------------------------------------------------------

function compare(field: Field, a: CellValue | undefined, b: CellValue | undefined): number {
  // Empty cells go last whichever way the sort runs; the caller turns this round for descending.
  if (isEmpty(a) && isEmpty(b)) return 0;
  if (field.type === "number" && typeof a === "number" && typeof b === "number") return a - b;
  if (field.type === "checkbox") return (a === true ? 1 : 0) - (b === true ? 1 : 0);
  if (field.type === "singleSelect" && field.choices) {
    const order = (value: CellValue | undefined) => field.choices!.findIndex((choice) => choice.id === value);
    return order(a) - order(b);
  }
  return displayValue(field, a).localeCompare(displayValue(field, b), undefined, { numeric: true, sensitivity: "base" });
}

function matches(field: Field, value: CellValue | undefined, rule: FilterRule): boolean {
  const shown = displayValue(field, value).toLowerCase();
  const wanted = rule.value.trim().toLowerCase();
  switch (rule.op) {
    case "isEmpty":
      return isEmpty(value);
    case "isNotEmpty":
      return !isEmpty(value);
    case "contains":
      return wanted === "" || shown.includes(wanted);
    case "notContains":
      return wanted === "" || !shown.includes(wanted);
    case "is":
      if (field.type === "checkbox") return (value === true) === TRUE_WORDS.has(wanted);
      if (field.type === "multiSelect") return wanted === "" || shown.split(", ").includes(wanted);
      return wanted === "" || shown === wanted;
    case "isNot":
      if (field.type === "checkbox") return (value === true) !== TRUE_WORDS.has(wanted);
      return wanted === "" || shown !== wanted;
    case "gt":
    case "lt": {
      if (wanted === "") return true;
      const left = field.type === "number" ? (typeof value === "number" ? value : NaN) : NaN;
      const right = Number(wanted);
      if (!Number.isNaN(left) && !Number.isNaN(right)) return rule.op === "gt" ? left > right : left < right;
      if (isEmpty(value)) return false;
      return rule.op === "gt" ? shown > wanted : shown < wanted;
    }
  }
}

/** The records the owner sees, in the order they see them: filtered, searched and sorted as the view says. */
export function visibleRecords(table: Table, search = ""): TableRecord[] {
  const fields = new Map(table.fields.map((field) => [field.id, field]));
  const filters = table.view.filters.filter((rule) => fields.has(rule.fieldId));
  const query = search.trim().toLowerCase();
  const shownFields = table.fields.filter((field) => !table.view.hidden.includes(field.id));
  let records = table.records.filter((record) =>
    filters.every((rule) => matches(fields.get(rule.fieldId)!, record.cells[rule.fieldId], rule)),
  );
  if (query !== "") {
    records = records.filter((record) =>
      shownFields.some((field) => displayValue(field, record.cells[field.id]).toLowerCase().includes(query)),
    );
  }
  const sorts = table.view.sorts.filter((rule) => fields.has(rule.fieldId));
  if (sorts.length > 0) {
    records = records
      .map((record, index) => ({ record, index }))
      .sort((a, b) => {
        for (const rule of sorts) {
          const field = fields.get(rule.fieldId)!;
          const left = a.record.cells[rule.fieldId];
          const right = b.record.cells[rule.fieldId];
          // Empty cells stay at the end in both directions.
          if (isEmpty(left) !== isEmpty(right)) return isEmpty(left) ? 1 : -1;
          const order = compare(field, left, right);
          if (order !== 0) return rule.direction === "asc" ? order : -order;
        }
        return a.index - b.index;
      })
      .map((each) => each.record);
  }
  return records;
}
