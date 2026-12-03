import { useEffect, useRef, useState } from "react";
import { cleanLatex, loadKatex, typeset, type Typeset } from "./formula";

/**
 * A formula inside a sentence of a page. It shows typeset; clicking it, where the page can be changed, shows its
 * LaTeX in a small box to change, and leaving the box shows the result again. A formula that cannot be read shows its
 * LaTeX as it is, with the reason when pointed at, and never breaks the page.
 */
export function FormulaView({ latex, editable, onChange }: { latex: string; editable: boolean; onChange: (latex: string) => void }) {
  const [shown, setShown] = useState<Typeset | null>(null);
  const [editing, setEditing] = useState(latex === "" && editable);
  const [draft, setDraft] = useState(latex);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    void loadKatex().then(
      (katex) => current && setShown(typeset(katex, latex)),
      () => current && setShown({ problem: "Formulas could not be loaded. Reload the page to try again." }),
    );
    return () => {
      current = false;
    };
  }, [latex]);

  useEffect(() => {
    if (editing) box.current?.focus();
  }, [editing]);

  const finish = (keep: boolean) => {
    setEditing(false);
    const next = cleanLatex(draft);
    if (keep && next !== latex && next !== "") onChange(next);
    else setDraft(latex);
  };

  if (editing) {
    return (
      <span contentEditable={false} className="catervas-formula-edit inline-flex items-baseline">
        <span aria-hidden className="text-ink-3">$</span>
        <input
          ref={box}
          value={draft}
          aria-label="The formula, in LaTeX"
          size={Math.max(4, draft.length + 1)}
          className="mx-px rounded-sm border border-line-mid bg-hover px-1 font-mono text-[0.9em]"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => finish(true)}
          onKeyDown={(event) => {
            // Keys typed into the box are the box's, not the page's.
            event.stopPropagation();
            if (event.key === "Enter") {
              event.preventDefault();
              finish(true);
            } else if (event.key === "Escape") {
              event.preventDefault();
              finish(false);
            }
          }}
        />
        <span aria-hidden className="text-ink-3">$</span>
      </span>
    );
  }

  const open = () => {
    if (!editable) return;
    setDraft(latex);
    setEditing(true);
  };
  const common = {
    contentEditable: false as const,
    onClick: open,
    role: editable ? "button" : undefined,
    tabIndex: editable ? 0 : undefined,
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Enter") open();
    },
  };
  if (shown === null) return <span {...common} className="catervas-formula font-mono text-[0.9em] text-ink-3">{latex}</span>;
  if ("problem" in shown) {
    return (
      <span {...common} title={shown.problem} className="catervas-formula catervas-formula-problem font-mono text-[0.9em] underline decoration-dotted">
        {latex}
      </span>
    );
  }
  return (
    <span
      {...common}
      title={editable ? "A formula. Click to change it." : undefined}
      aria-label={`Formula: ${latex}`}
      className={`catervas-formula ${editable ? "cursor-pointer rounded-sm hover:bg-hover" : ""}`}
      // KaTeX's own HTML, made with nothing trusted: see `typeset`.
      dangerouslySetInnerHTML={{ __html: shown.html }}
    />
  );
}
