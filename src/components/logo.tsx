import Link from "next/link";

/** Original mark: a paper slip with a folded corner and three candles. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        d="M5 3h13l5 5v17H5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M18 3v5h5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9.5 13v10M14 11v10M18.5 15v8" stroke="currentColor" strokeWidth="1" opacity="0.55" />
      <rect x="8" y="15" width="3" height="5" fill="var(--down)" />
      <rect x="12.5" y="13" width="3" height="6" fill="var(--up)" />
      <rect x="17" y="17" width="3" height="4" fill="var(--amber)" />
    </svg>
  );
}

export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2 text-ink" aria-label="PaperTrade Academy">
      <LogoMark />
      {!compact && (
        <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight">
          PaperTrade <span className="font-medium text-muted">Academy</span>
        </span>
      )}
    </Link>
  );
}
