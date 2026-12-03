/**
 * The names a person may give an instruction file they add to an agent, such as
 * RULES.md. The daemon checks the same rule again before it saves anything.
 */

/** A name for a new instruction file: letters, digits, spaces, dots, dashes and underscores, ending in .md. */
const ADDED_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,60}\.md$/i;

/** What a person typed as a new file's name, with ".md" added when they left it out. */
export function addedFileName(typed: string): string {
  const name = typed.trim();
  return name === "" || /\.md$/i.test(name) ? name : `${name}.md`;
}

/** Why a new file cannot have this name, or null when it can. */
export function addedFileProblem(name: string, taken: string[]): string | null {
  if (name === "") return null;
  if (!ADDED_FILE_NAME.test(name)) {
    return "Use only letters, digits, spaces, dots, dashes and underscores, starting with a letter or digit.";
  }
  if (taken.some((each) => each.toLowerCase() === name.toLowerCase())) return "There is already a file with that name.";
  return null;
}
