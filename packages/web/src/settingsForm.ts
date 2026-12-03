/**
 * The settings form edits a harness's JSON settings file without owning it:
 * it reads the text, changes only the key it was asked to, and writes the text
 * back with every other key as it was. Nothing here touches the screen.
 */

export type FormValue = boolean | string | Record<string, string> | undefined;

/** The file's settings, or the reason they cannot be read. An empty file is no settings yet. */
export function parseSettings(text: string): { settings: Record<string, unknown> } | { mistake: string } {
  if (text.trim() === "") return { settings: {} };
  try {
    const value = JSON.parse(text) as unknown;
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return { mistake: "The file must hold one set of settings between { and }." };
    }
    return { settings: value as Record<string, unknown> };
  } catch (error) {
    return { mistake: (error as Error).message };
  }
}

/**
 * The text of the file with one key changed. `undefined` removes the key, so
 * the harness's own default applies again. Keys keep their order; a new key
 * goes at the end.
 */
export function withSetting(text: string, key: string, value: FormValue): string {
  const parsed = parseSettings(text);
  if ("mistake" in parsed) throw new Error(parsed.mistake);
  const next: Record<string, unknown> = { ...parsed.settings };
  if (value === undefined) delete next[key];
  else next[key] = value;
  if (Object.keys(next).length === 0) return "";
  return `${JSON.stringify(next, null, 2)}\n`;
}

/** Whether the settings let the harness act without asking, which Catervas then never hears about. */
export function preApproves(settings: Record<string, unknown>): boolean {
  const permissions = settings.permissions;
  if (permissions === null || typeof permissions !== "object") return false;
  const { allow, defaultMode } = permissions as { allow?: unknown; defaultMode?: unknown };
  const allows = Array.isArray(allow) && allow.length > 0;
  const mode = typeof defaultMode === "string" && defaultMode !== "default" && defaultMode !== "manual";
  return allows || mode;
}
