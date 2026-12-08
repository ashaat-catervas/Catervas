import { useEffect, useState } from "react";
import { call, type DesignEntry, type DesignSystemView } from "./designSystemApi";
import { CanvasView, canvasOf, frameAddress, stageClass } from "./DesignSystemPreview";
import type { MockupPlace } from "./mockupAddress";

/**
 * A mockup alone in its own browser tab, at the full size of the tab, so that the person goes through it as a visitor
 * does (mockupAddress.ts). Nothing of the app is around it. The mockup runs in the same closed frame as in the app, with
 * the design system's current values; a mockup laid out from components shows each component in its own frame.
 */
export function MockupPage({ place }: { place: MockupPlace }) {
  const base = `/api/groups/${encodeURIComponent(place.groupId)}/design-systems/${encodeURIComponent(place.systemId)}`;
  const [found, setFound] = useState<{ view: DesignSystemView; entry: DesignEntry } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    // The tab takes the look the mockup opened in, so the space around the frame matches it.
    document.documentElement.setAttribute("data-theme", place.theme);
    document.documentElement.style.colorScheme = place.theme;
    let gone = false;
    call<DesignSystemView>("GET", base)
      .then((view) => {
        if (gone) return;
        const entry = view.entries.find((each) => each.id === place.entryId && each.section === "mockups");
        if (!entry) return setProblem("That mockup is no longer in the design system.");
        document.title = `${entry.name} · Mockup`;
        setFound({ view, entry });
      })
      .catch((error: Error) => !gone && setProblem(error.message));
    return () => {
      gone = true;
    };
  }, [base, place.entryId, place.theme]);

  if (problem) {
    return (
      <main className="flex h-dvh items-center justify-center bg-canvas p-6 text-ink-2">
        <p role="alert">{problem}</p>
      </main>
    );
  }
  if (!found) return <main className={`h-dvh ${stageClass(place.theme)}`} aria-busy />;
  const canvas = canvasOf(found.entry);
  return (
    <main className={`h-dvh w-full ${canvas ? "overflow-auto" : "overflow-hidden"} ${stageClass(place.theme)}`} aria-label={`Mockup: ${found.entry.name}`}>
      {canvas ? (
        <CanvasView base={base} view={found.view} canvas={canvas} theme={place.theme} interactive />
      ) : (
        // The frame is the whole tab and scrolls on its own, as the mockup's page would. It has the same sandbox as the
        // frames of the app (DesignSystemPreview.tsx), and its address gets the policy of its own (design-system.ts).
        <iframe
          title={`Mockup: ${found.entry.name}`}
          src={frameAddress(base, found.entry, place.theme)}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          className="block h-full w-full border-0"
          style={{ colorScheme: place.theme }}
        />
      )}
    </main>
  );
}
