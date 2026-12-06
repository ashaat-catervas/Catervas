import type { ComponentType } from "react";
import type { FirstUseChoice } from "@catervas/daemon";
import { COLOURS, CutSymbol, type SymbolProps } from "./placeSymbols";

/**
 * The symbols of the kinds of project on the first-use question (owner, 6 December 2026: drawn symbols of good quality
 * in place of emojis). They are drawn as the rail's are: a solid coloured shape with its details cut out, so they read
 * at 20 pixels and on a light or dark page alike. Each kind has a colour and a shape of its own, and none repeats the
 * shape of a place on the rail.
 */

/** Software product: a blue window with a pale title bar and the signs of code cut out. */
export function SoftwareSymbol(props: SymbolProps) {
  return (
    <CutSymbol
      {...props}
      keep={<rect x="2" y="3.5" width="20" height="17" rx="3" />}
      cut={
        <>
          <path d="M4.9 5.6h.01M7.3 5.6h.01M9.7 5.6h.01" strokeWidth="1.5" />
          <path d="M8.8 10.4 6.2 13.2l2.6 2.8M15.2 10.4l2.6 2.8-2.6 2.8M13 9.6l-2 7.2" strokeWidth="1.9" />
        </>
      }
      body={
        <>
          <rect x="1" y="2" width="22" height="21" fill={COLOURS.blue} />
          <rect x="1" y="2" width="22" height="5.6" fill={COLOURS.blueLight} />
        </>
      }
    />
  );
}

/** Client work: an orange briefcase with a pale handle, its seam and clasp cut out. */
export function ClientSymbol(props: SymbolProps) {
  return (
    <CutSymbol
      {...props}
      keep={
        <>
          <rect x="2" y="7" width="20" height="14" rx="2.6" />
          <path d="M8.6 7.4V5.3a1.8 1.8 0 0 1 1.8-1.8h3.2a1.8 1.8 0 0 1 1.8 1.8v2.1" fill="none" stroke="#fff" strokeWidth="2" />
        </>
      }
      cut={
        <>
          <path d="M2 12.9h7.6M14.4 12.9H22" strokeWidth="1.4" />
          <rect x="10.2" y="11.1" width="3.6" height="3.6" rx="1" strokeWidth="1.3" />
        </>
      }
      body={
        <>
          <rect x="1" y="1" width="22" height="6.6" fill={COLOURS.orangeLight} />
          <rect x="1" y="7.6" width="22" height="15" fill={COLOURS.orange} />
        </>
      }
    />
  );
}

/** Marketing and content: a pink megaphone with pale sound waves, the join of its mouthpiece cut out. */
export function MarketingSymbol(props: SymbolProps) {
  return (
    <CutSymbol
      {...props}
      keep={
        <>
          <path d="M3 9.2h3.6l8.6-4.6v14.8l-8.6-4.6H3a1 1 0 0 1-1-1V10.2a1 1 0 0 1 1-1z" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="m7.4 15.4 1.5 4.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M18.4 9.3a3.9 3.9 0 0 1 0 5.4M20.8 6.8a7.4 7.4 0 0 1 0 10.4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        </>
      }
      cut={<path d="M6.9 9.6v4.8" strokeWidth="1.3" />}
      body={
        <>
          <rect x="1" y="1" width="16.6" height="22" fill={COLOURS.pink} />
          <rect x="17.6" y="1" width="6" height="22" fill={COLOURS.pinkLight} />
        </>
      }
    />
  );
}

/** Your own business: a green shop with a pale scalloped awning, its window and door cut out. */
export function BusinessSymbol(props: SymbolProps) {
  return (
    <CutSymbol
      {...props}
      keep={
        <>
          <path d="M3.4 3h17.2l1.9 5.2a2.625 2.625 0 0 1-5.25 0 2.625 2.625 0 0 1-5.25 0 2.625 2.625 0 0 1-5.25 0 2.625 2.625 0 0 1-5.25 0z" />
          <rect x="3.5" y="11.6" width="17" height="9.9" rx="1.6" />
        </>
      }
      cut={
        <>
          <rect x="6.2" y="14" width="4.6" height="3.6" rx="0.9" fill="#000" stroke="none" />
          <rect x="13.2" y="14" width="4.4" height="8" rx="0.9" fill="#000" stroke="none" />
        </>
      }
      body={
        <>
          <rect x="1" y="1" width="22" height="10.9" fill={COLOURS.greenLight} />
          <rect x="1" y="11.2" width="22" height="12" fill={COLOURS.green} />
        </>
      }
    />
  );
}

/** Research and writing: an open violet book, its spine and lines of writing cut out. */
export function ResearchSymbol(props: SymbolProps) {
  const left = "M12 6.3C10 4.7 7.2 4.1 3.5 4.3a1 1 0 0 0-1 1v12.6a1 1 0 0 0 1 1c3.5-.1 6.3.5 8.5 2.1z";
  const right = "M12 6.3c2-1.6 4.8-2.2 8.5-2a1 1 0 0 1 1 1v12.6a1 1 0 0 1-1 1c-3.5-.1-6.3.5-8.5 2.1z";
  return (
    <CutSymbol
      {...props}
      keep={
        <>
          <path d={left} />
          <path d={right} />
        </>
      }
      cut={
        <>
          <path d="M12 6.6V21" strokeWidth="1.3" />
          <path d="M5.6 9.3h3.6M5.6 12.6h3.6M14.8 9.3h3.6M14.8 12.6h2.4" strokeWidth="1.6" />
        </>
      }
      body={
        <>
          <rect x="1" y="2" width="11" height="21" fill={COLOURS.violet} />
          <rect x="12" y="2" width="11" height="21" fill={COLOURS.violetDeep} />
        </>
      }
    />
  );
}

/** Something else: a large yellow spark with a small amber one and a dot. It needs no cut-outs. */
export function OtherSymbol({ size = 20, className }: SymbolProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" aria-hidden className={className}>
      <path d="M10 4.5c.65 4.7 2.8 6.85 7.5 7.5-4.7.65-6.85 2.8-7.5 7.5-.65-4.7-2.8-6.85-7.5-7.5 4.7-.65 6.85-2.8 7.5-7.5z" fill={COLOURS.yellow} stroke={COLOURS.yellow} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M18.6 1.8c.3 2.1 1.2 3 3.3 3.3-2.1.3-3 1.2-3.3 3.3-.3-2.1-1.2-3-3.3-3.3 2.1-.3 3-1.2 3.3-3.3z" fill={COLOURS.amber} stroke={COLOURS.amber} strokeWidth="1" strokeLinejoin="round" />
      <circle cx="18.6" cy="18.4" r="1.7" fill={COLOURS.amber} />
    </svg>
  );
}

/** The symbol of each kind of project. */
export const PROJECT_SYMBOLS: Record<FirstUseChoice, ComponentType<SymbolProps>> = {
  software: SoftwareSymbol,
  client: ClientSymbol,
  marketing: MarketingSymbol,
  business: BusinessSymbol,
  research: ResearchSymbol,
  other: OtherSymbol,
};
