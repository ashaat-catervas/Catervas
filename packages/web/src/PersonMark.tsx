import { initialOf, personTone } from "./people";

/**
 * A person's round mark: their initial on their own colour. Agents are drawn
 * as Cato squares, so a round mark always means a person. An invited person
 * who has not signed in yet has a dashed ring and no colour.
 */
export function PersonMark({
  personId,
  name,
  size = 28,
  invited = false,
  className = "",
}: {
  personId: string;
  name: string;
  size?: number;
  invited?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none ${
        invited ? "border border-dashed border-line-strong bg-surface text-ink-3" : "text-white"
      } ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.43)),
        ...(invited ? {} : { background: personTone(personId) }),
      }}
    >
      {initialOf(name)}
    </span>
  );
}
