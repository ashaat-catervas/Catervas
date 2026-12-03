import type { SlashCommand } from "@catervas/core";

/**
 * What has been typed of a command name, while the message box holds a slash
 * and the start of a name and nothing else. null when no menu should show.
 */
export function commandQuery(text: string): string | null {
  const typed = /^\/(\S*)$/.exec(text);
  return typed ? typed[1]! : null;
}

/** Codex names its skills with a "$" in front. A person looking for one types only the name. */
const bare = (name: string) => name.replace(/^\$/, "").toLowerCase();

/**
 * The commands that match what was typed: names that begin with it first,
 * then names that contain it, then commands whose description mentions it.
 * Within each, the harness's own order is kept.
 */
export function matchCommands(commands: SlashCommand[], query: string): SlashCommand[] {
  const wanted = query.toLowerCase().replace(/^\$/, "");
  if (wanted === "") return commands;
  const starts: SlashCommand[] = [];
  const contains: SlashCommand[] = [];
  const described: SlashCommand[] = [];
  for (const command of commands) {
    const name = bare(command.name);
    if (name.startsWith(wanted)) starts.push(command);
    else if (name.includes(wanted)) contains.push(command);
    else if (command.description.toLowerCase().includes(wanted)) described.push(command);
  }
  return [...starts, ...contains, ...described];
}

/**
 * How a command is written in a message. Codex reads a skill's name written
 * with its "$" anywhere in a message, and treats "/$name" as ordinary text,
 * so those are written without the slash.
 */
export function commandText(command: SlashCommand): string {
  return command.name.startsWith("$") ? command.name : `/${command.name}`;
}

/**
 * Whether what was typed is already a whole command that takes nothing after
 * it, so pressing Enter should send it rather than pick from the menu.
 */
export function isComplete(text: string, command: SlashCommand | undefined): boolean {
  return command !== undefined && command.hint === null && text === commandText(command);
}
