import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDismiss } from "./Menu";

export interface ChooserChoice {
  value: string;
  name: string;
  description?: string | null;
}

const WIDTH = 264;
const GAP = 6;

/**
 * Where the list sits: below the button when it fits, above it otherwise (the
 * chat's choosers sit at the foot of the page), and always inside the window.
 */
function place(button: HTMLElement, height: number, width: number): { left: number; top: number; up: boolean } {
  const box = button.getBoundingClientRect();
  const left = Math.max(8, Math.min(box.left, window.innerWidth - width - 8));
  const below = window.innerHeight - box.bottom - GAP - 8;
  const up = below < height && box.top > below;
  return { left, top: up ? Math.max(8, box.top - GAP - height) : box.bottom + GAP, up };
}

/**
 * A named choice that opens a list of its choices drawn in Catervas's own colours,
 * in place of the browser's drop-down, whose list the operating system draws
 * and which therefore ignores Catervas's light and dark themes.
 *
 * It has two looks. The quiet one, under the chat's message box, shows its name
 * beside its value. The field one, in forms, looks like a text field: its name
 * is read out but not shown, and it shows its placeholder until something is chosen.
 */
export function Chooser({
  label,
  value,
  choices,
  onChange,
  look = "quiet",
  placeholder,
  disabled = false,
  className = "",
}: {
  label: string;
  value: string;
  choices: ChooserChoice[];
  onChange: (value: string) => void;
  look?: "quiet" | "field";
  /** What the field look shows while no choice is made. */
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number; up: boolean; width: number } | null>(null);
  const [active, setActive] = useState(0);
  // A panel that slides over the page, such as Settings, is drawn above everything
  // in the page, so a list opened from inside one has to be drawn inside it too.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const id = useId();
  const current = choices.find((choice) => choice.value === value);

  const close = (refocus: boolean) => {
    setOpen(false);
    setAt(null);
    if (refocus) button.current?.focus();
  };
  useDismiss(open, close, [list, button]);

  // Once the list is drawn its height is known, so it can be placed above the button if need be.
  useEffect(() => {
    if (!open || !button.current || !list.current) return;
    // In a form the list is at least as wide as its field, so that long names are not cut short.
    const width =
      look === "field" ? Math.min(Math.max(WIDTH, button.current.offsetWidth), window.innerWidth - 16) : WIDTH;
    setAt({ ...place(button.current, list.current.offsetHeight, width), width });
  }, [open]);

  // The keyboard moves into the list only once it is placed and shown: a browser
  // will not focus an element that is still hidden.
  useEffect(() => {
    if (open && at) list.current?.focus();
  }, [open, at]);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const show = () => {
    setActive(Math.max(0, choices.findIndex((choice) => choice.value === value)));
    setHost(button.current?.closest("dialog") ?? document.body);
    setOpen(true);
  };
  const choose = (index: number) => {
    const choice = choices[index];
    close(true);
    if (choice && choice.value !== value) onChange(choice.value);
  };

  const onListKey = (event: React.KeyboardEvent) => {
    const last = choices.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]!);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(active);
    } else if (event.key === "Escape") {
      // Escape closes only the list. Stopping it here keeps a panel the list was
      // opened in, such as Settings, from closing along with it.
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") {
      close(false);
    } else if (event.key.length === 1 && /\S/.test(event.key)) {
      // Typing the start of a name jumps to it, as in the browser's own list.
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + event.key.toLowerCase(), at: now };
      const found = choices.findIndex((choice) => choice.name.toLowerCase().startsWith(typed.current.text));
      if (found >= 0) setActive(found);
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={look === "field" ? `${label}: ${current?.name ?? placeholder ?? "nothing chosen"}` : undefined}
        disabled={disabled}
        title={current?.description ?? undefined}
        className={
          look === "field"
            ? `field inline-flex cursor-pointer items-center gap-2 text-left ${className}`
            : `group inline-flex h-7 min-w-0 cursor-pointer items-center gap-1 rounded-md border border-transparent pr-1.5 pl-2 text-[12px] text-ink-3 transition-colors hover:border-line hover:bg-hover focus-visible:border-focus focus-visible:outline-none aria-expanded:border-line aria-expanded:bg-hover ${className}`
        }
        onClick={() => (open ? close(false) : show())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            show();
          }
        }}
      >
        {look === "field" ? (
          <span className={`min-w-0 flex-1 truncate ${current ? "" : "text-ink-3"}`}>
            {current?.name ?? placeholder ?? ""}
          </span>
        ) : (
          <>
            <span>{label}</span>
            <span className="min-w-0 truncate font-medium text-ink-2 group-hover:text-ink">{current?.name ?? value}</span>
          </>
        )}
        <ChevronDown
          size={look === "field" ? 14 : 12}
          aria-hidden
          className={`shrink-0 text-ink-3 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open &&
        createPortal(
          <div
            ref={list}
            id={`${id}-list`}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            className="pop fixed z-50 max-h-[min(22rem,60vh)] overflow-y-auto p-1 outline-none"
            // Drawn out of sight for one frame, until its height is known and it can be placed.
            style={{
              width: at?.width ?? WIDTH,
              left: at?.left ?? 0,
              top: at?.top ?? 0,
              visibility: at ? "visible" : "hidden",
              transformOrigin: at?.up ? "bottom" : "top",
            }}
            onKeyDown={onListKey}
          >
            {choices.map((choice, index) => {
              const chosen = choice.value === value;
              return (
                <div
                  key={choice.value}
                  id={`${id}-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={chosen}
                  className={`flex cursor-pointer items-start gap-2 rounded-md px-2.5 py-1.5 text-[13px] text-ink ${index === active ? "bg-hover" : ""}`}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(index)}
                >
                  {/* A list with nothing chosen yet keeps no empty column for the check. */}
                  {current && (
                    <span aria-hidden className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-ink-2">
                      {chosen && <Check size={14} />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    {/* In a form a long name, such as a repository's, runs onto a second line, because its end is what tells it apart. */}
                    <span
                      className={`block ${look === "field" ? "[overflow-wrap:anywhere]" : "truncate"} ${chosen ? "font-medium" : ""}`}
                    >
                      {choice.name}
                    </span>
                    {choice.description && (
                      <span className="mt-0.5 block text-[12px] leading-snug text-ink-3">{choice.description}</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>,
          host ?? document.body,
        )}
    </>
  );
}
