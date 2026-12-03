import { useId, type ReactNode } from "react";

/**
 * The logo of each ecosystem: a rounded tile in a colour of its own with a white symbol drawn for the kind of work.
 * The colours are fixed, not taken from the theme, so a logo looks the same on the light and the dark page, as a
 * company's logo does. A host may list an ecosystem this file does not know; it gets its first letter on a plain tile.
 */
interface EcosystemLook {
  /** The two ends of the tile's colour, from the top left to the bottom right. */
  from: string;
  to: string;
  /** The symbol, drawn in white on a 24 by 24 grid. */
  symbol: ReactNode;
}

const STROKE = {
  fill: "none",
  stroke: "#fff",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export const ECOSYSTEM_LOOKS: Record<string, EcosystemLook> = {
  // A loudspeaker with its sound going out, for campaigns and posts.
  marketing: {
    from: "#FF9A4D",
    to: "#E8452C",
    symbol: (
      <>
        <path d="M4.5 10.2v3.6c0 .6.5 1.1 1.1 1.1h1.9l5 3.9V5.2l-5 3.9H5.6c-.6 0-1.1.5-1.1 1.1Z" fill="#fff" />
        <path d="M15.6 9.4a3.7 3.7 0 0 1 0 5.2" {...STROKE} />
        <path d="M18.2 6.8a7.4 7.4 0 0 1 0 10.4" {...STROKE} />
      </>
    ),
  },
  // Two angle brackets and a slash, the marks code is written between.
  "software-development": {
    from: "#6A6CF6",
    to: "#3A2FB8",
    symbol: (
      <>
        <path d="M8 7.5 3.5 12 8 16.5" {...STROKE} />
        <path d="M16 7.5 20.5 12 16 16.5" {...STROKE} />
        <path d="M13.4 5.5 10.6 18.5" {...STROKE} />
      </>
    ),
  },
  // The nib of a fountain pen, for drafting and editing.
  writing: {
    from: "#23B58A",
    to: "#0B6B58",
    symbol: (
      <>
        <path d="M12 3.5 17 9.6 14.6 18h-5.2L7 9.6Z" {...STROKE} />
        <path d="M12 3.5v7.3" {...STROKE} />
        <circle cx="12" cy="12.2" r="1.4" fill="#fff" />
        <path d="M9.2 20.5h5.6" {...STROKE} />
      </>
    ),
  },
  // A magnifying glass over a small chart: finding sources and reading the evidence.
  research: {
    from: "#3AA8F5",
    to: "#1D4FC4",
    symbol: (
      <>
        <circle cx="10.5" cy="10.5" r="6" {...STROKE} />
        <path d="m15 15 5 5" {...STROKE} strokeWidth={2.4} />
        <path d="M8.2 12.6v-1.4M10.5 12.6V8.4M12.8 12.6v-2.6" {...STROKE} strokeWidth={1.7} />
      </>
    ),
  },
  // A receipt with its lines and a total, for the books, the invoices and the bills.
  accounting: {
    from: "#F2B84B",
    to: "#B4690E",
    symbol: (
      <>
        <path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4Z" {...STROKE} />
        <path d="M9 8h6M9 11.5h6" {...STROKE} strokeWidth={1.7} />
        <path d="M12.5 15.5H15" {...STROKE} strokeWidth={2.2} />
      </>
    ),
  },
};

/** The logo of one ecosystem, `size` pixels square. */
export function EcosystemLogo({ id, title, size = 36 }: { id: string; title: string; size?: number }) {
  const gradient = useId();
  const look = ECOSYSTEM_LOOKS[id];
  const radius = Math.round(size * 0.24);
  if (!look) {
    return (
      <span
        aria-hidden
        className="inline-flex shrink-0 items-center justify-center bg-primary font-semibold text-primary-ink"
        style={{ width: size, height: size, borderRadius: radius, fontSize: size * 0.42 }}
      >
        {title.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 36 36" className="shrink-0">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={look.from} />
          <stop offset="1" stopColor={look.to} />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="8.5" fill={`url(#${gradient})`} />
      {/* A thin light edge along the top, so the tile reads as a raised piece on the dark page too. */}
      <rect x="0.5" y="0.5" width="35" height="35" rx="8" fill="none" stroke="#fff" strokeOpacity="0.18" />
      <g transform="translate(6 6)">{look.symbol}</g>
    </svg>
  );
}
