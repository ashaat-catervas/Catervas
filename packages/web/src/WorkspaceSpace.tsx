import type { ReadyMadeSpaceId } from "@catervas/core";
import { CHOICES, spaceOf } from "./firstUse";
import { FIELD } from "./ui";

/** The value of the choice for a workspace that starts empty. */
const EMPTY = "";

/**
 * The choice of ready-made space for a new workspace, beside its name (card kcard_f85a081cd1): Software product,
 * Financial management, Content generation or Marketing, the same four the first-use question offers, or an empty
 * workspace. A space gives the board its columns and the workspace two starter pages; on a person's own computer its
 * agent also gets an ecosystem and a job, switched off.
 */
export function WorkspaceSpace({
  value,
  onChange,
  className = "",
}: {
  value: ReadyMadeSpaceId | null;
  onChange: (value: ReadyMadeSpaceId | null) => void;
  className?: string;
}) {
  const spaces = CHOICES.filter((choice) => spaceOf(choice.id) !== null);
  return (
    <label className={`flex items-center gap-1.5 text-[13px] text-ink-2 ${className}`}>
      <span className="shrink-0">Start as</span>
      <select
        aria-label="What the new workspace starts as"
        className={`${FIELD} h-9 w-auto min-w-0`}
        value={value ?? EMPTY}
        onChange={(event) => onChange(event.target.value === EMPTY ? null : (event.target.value as ReadyMadeSpaceId))}
      >
        <option value={EMPTY}>An empty workspace</option>
        {spaces.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.title}
          </option>
        ))}
      </select>
    </label>
  );
}
