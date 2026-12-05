import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../styles.css";
import { HomePreview } from "./HomePreview";
import { BUSY, NEW } from "./sample";

/*
 * The preview page (preview.html). It shows the new Home with made-up data and a small bar above it to change the
 * theme, the sample and the width. It never talks to a Catervas daemon, and `vite build` leaves it out, because the
 * build takes only index.html.
 *
 * Open it with `pnpm --filter @catervas/web preview:home`, then /preview.html on the address Vite prints.
 * With ?bare in the address the bar is hidden; the phone view loads the page that way in a frame.
 */

type Theme = "light" | "dark";
type Sample = "busy" | "new";
type Width = "desktop" | "phone";

const query = new URLSearchParams(window.location.search);
const bare = query.has("bare");

function choice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const value = query.get(key);
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function Preview() {
  const [theme, setTheme] = useState<Theme>(choice<Theme>("theme", ["light", "dark"], "light"));
  const [sample, setSample] = useState<Sample>(choice<Sample>("sample", ["busy", "new"], "busy"));
  const [width, setWidth] = useState<Width>(choice<Width>("width", ["desktop", "phone"], "desktop"));

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    if (bare) return;
    const next = new URLSearchParams({ theme, sample, width });
    window.history.replaceState(null, "", `?${next.toString()}`);
  }, [theme, sample, width]);

  const workspace = sample === "busy" ? BUSY : NEW;
  if (bare) return <HomePreview workspace={workspace} />;

  return (
    <div className="flex h-dvh flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-sunken px-4 py-2 text-[12px]">
        <span className="font-semibold text-ink">Preview: a new Home for a workspace</span>
        <span className="text-ink-3">Made-up data. Nothing here is saved.</span>
        <span className="ml-auto flex flex-wrap items-center gap-3">
          <Toggle label="Theme" value={theme} choices={["light", "dark"]} words={["Light", "Dark"]} onChange={setTheme} />
          <Toggle label="Sample" value={sample} choices={["busy", "new"]} words={["A busy day", "A new workspace"]} onChange={setSample} />
          <Toggle label="Width" value={width} choices={["desktop", "phone"]} words={["Computer", "Phone"]} onChange={setWidth} />
        </span>
      </div>
      {width === "desktop" ? (
        <div className="min-h-0 flex-1">
          <HomePreview workspace={workspace} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 justify-center overflow-auto bg-sunken py-6">
          <iframe
            key={`${theme}-${sample}`}
            title="The new Home on a phone"
            src={`preview.html?bare&theme=${theme}&sample=${sample}`}
            className="h-[844px] w-[390px] shrink-0 rounded-[24px] border border-line-mid bg-canvas"
          />
        </div>
      )}
    </div>
  );
}

function Toggle<T extends string>({
  label,
  value,
  choices,
  words,
  onChange,
}: {
  label: string;
  value: T;
  choices: readonly T[];
  words: readonly string[];
  onChange: (next: T) => void;
}) {
  return (
    <span role="radiogroup" aria-label={label} className="flex items-center rounded-md border border-line p-0.5">
      {choices.map((each, index) => (
        <button
          key={each}
          type="button"
          role="radio"
          aria-checked={value === each}
          onClick={() => onChange(each)}
          className={`h-6 rounded-[5px] px-2 font-medium ${value === each ? "bg-active text-ink" : "text-ink-2 hover:text-ink"}`}
        >
          {words[index]}
        </button>
      ))}
    </span>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
