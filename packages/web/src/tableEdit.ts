import { changeFieldType, coerceValue, TABLE_LIMITS, tableId, type CellValue, type Field, type FieldType, type Table } from "@catervas/core";

/**
 * The changes the spreadsheet editor makes to a table, kept apart from the
 * screen so that they can be tested on their own. Each returns a new table.
 */

/** A table with one cell set, and the field kept up to date when a new choice was added. */
export function withCell(table: Table, recordId: string, field: Field, value: CellValue | undefined): Table {
  const fields = table.fields.map((each) => (each.id === field.id ? field : each));
  const records = table.records.map((record) => {
    if (record.id !== recordId) return record;
    const cells = { ...record.cells };
    if (value === undefined) delete cells[field.id];
    else cells[field.id] = value;
    return { ...record, cells };
  });
  return { ...table, fields, records };
}

/** What the person chose in the field editor. */
export interface FieldSpec {
  name: string;
  type: FieldType;
  choices: { id: string; name: string }[];
}

/** Why a field's list of choices cannot be saved, or null when it can. */
export function choicesProblem(choices: { name: string }[]): string | null {
  const seen = new Set<string>();
  for (const choice of choices) {
    const name = choice.name.trim();
    if (name === "") return "A choice has no name. Give it one, or remove it.";
    if (name.includes(",")) return `"${name}" holds a comma. Commas separate choices, so a choice's name cannot hold one.`;
    if (name.length > TABLE_LIMITS.name) return `A choice's name can be up to ${TABLE_LIMITS.name} characters.`;
    if (seen.has(name.toLowerCase())) return `Two choices are called "${name}".`;
    seen.add(name.toLowerCase());
  }
  if (choices.length > TABLE_LIMITS.choices) return `A field can have up to ${TABLE_LIMITS.choices} choices.`;
  return null;
}

/** Add a field (at `insertAt`, or at the end), or change one: its name, its type and its choices. */
export function saveField(table: Table, fieldId: string | null, spec: FieldSpec, insertAt?: number): Table {
  if (fieldId === null) {
    const field: Field = { id: tableId("fld"), name: spec.name, type: spec.type };
    if (spec.type === "singleSelect" || spec.type === "multiSelect") field.choices = spec.choices;
    const fields = [...table.fields];
    fields.splice(insertAt ?? fields.length, 0, field);
    return { ...table, fields };
  }
  const before = table.fields.find((each) => each.id === fieldId)!;
  const wasSelect = before.type === "singleSelect" || before.type === "multiSelect";
  let next = changeFieldType(table, fieldId, spec.type);
  const field = next.fields.find((each) => each.id === fieldId)!;
  const updated: Field = { ...field, name: spec.name };
  if (spec.type === "singleSelect" || spec.type === "multiSelect") {
    // The person's list is what counts. Values whose choice is no longer in that list are matched
    // by name, or emptied. A field that was not a select before had no list for the person to
    // edit, so the choices the type change made from its values are kept as well; without them
    // every value would be emptied.
    const listed = new Set(spec.choices.map((choice) => choice.name.toLowerCase()));
    const made = wasSelect ? [] : (field.choices ?? []).filter((choice) => !listed.has(choice.name.toLowerCase()));
    const choices = [...spec.choices, ...made].slice(0, TABLE_LIMITS.choices);
    const byName = new Map(choices.map((choice) => [choice.name.toLowerCase(), choice.id]));
    const keep = new Set(choices.map((choice) => choice.id));
    const nameOf = new Map((field.choices ?? []).map((choice) => [choice.id, choice.name.toLowerCase()]));
    const mapId = (id: string) => (keep.has(id) ? id : byName.get(nameOf.get(id) ?? ""));
    updated.choices = choices;
    next = {
      ...next,
      records: next.records.map((record) => {
        const value = record.cells[fieldId];
        if (value === undefined) return record;
        const cells = { ...record.cells };
        const kept = (Array.isArray(value) ? value : [value as string]).map(mapId).filter((id): id is string => !!id);
        if (kept.length === 0) delete cells[fieldId];
        else cells[fieldId] = Array.isArray(value) ? [...new Set(kept)] : kept[0]!;
        return { ...record, cells };
      }),
    };
  }
  return { ...next, fields: next.fields.map((each) => (each.id === fieldId ? updated : each)) };
}

/** Take a field out of the table, its values and the view's rules with it. */
export function removeField(table: Table, fieldId: string): Table {
  return {
    ...table,
    fields: table.fields.filter((field) => field.id !== fieldId),
    records: table.records.map((record) => {
      if (!(fieldId in record.cells)) return record;
      const cells = { ...record.cells };
      delete cells[fieldId];
      return { ...record, cells };
    }),
    view: {
      ...table.view,
      sorts: table.view.sorts.filter((rule) => rule.fieldId !== fieldId),
      filters: table.view.filters.filter((rule) => rule.fieldId !== fieldId),
      hidden: table.view.hidden.filter((id) => id !== fieldId),
    },
  };
}

/**
 * Paste text copied from a spreadsheet, with tabs between cells and lines
 * between rows, starting at one cell. `rowIds` and `fieldIds` are the records
 * and fields in the order the person sees them. Rows that run past the last
 * record become new records; cells that run past the last field are left out;
 * a value that does not fit its field leaves that cell as it was.
 */
export function pasteInto(
  table: Table,
  rowIds: string[],
  fieldIds: string[],
  at: { row: number; col: number },
  text: string,
): { table: Table; added: string[]; problem: string | null } {
  const rows = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n").map((line) => line.split("\t"));
  let current = table;
  let problem: string | null = null;
  const added: string[] = [];
  rows.forEach((values, r) => {
    let recordId = rowIds[at.row + r];
    if (recordId === undefined) {
      recordId = tableId("rec");
      added.push(recordId);
      current = { ...current, records: [...current.records, { id: recordId, cells: {} }] };
    }
    values.forEach((value, c) => {
      const fieldId = fieldIds[at.col + c];
      const field = fieldId === undefined ? undefined : current.fields.find((each) => each.id === fieldId);
      if (!field) return;
      const coerced = coerceValue(field, value, true);
      if (!coerced.ok) {
        problem ??= coerced.reason;
        return;
      }
      current = withCell(current, recordId!, coerced.field, coerced.value);
    });
  });
  return { table: current, added, problem };
}
