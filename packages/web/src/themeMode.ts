import { useEffect, useState } from "react";

/** Whether the dashboard is showing its light or its dark theme right now. */
function current(): "light" | "dark" {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/** The theme the dashboard is showing, kept up to date when the person switches it. */
export function useThemeMode(): "light" | "dark" {
  const [mode, setMode] = useState(current);
  useEffect(() => {
    const watcher = new MutationObserver(() => setMode(current()));
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watcher.disconnect();
  }, []);
  return mode;
}
