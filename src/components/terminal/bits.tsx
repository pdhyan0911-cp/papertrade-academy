import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatPct } from "@/lib/format";

/** Coloured number. The arrow keeps the meaning when colour is hard to tell apart. */
export function Delta({ value, children, arrow = false, className }: { value: number; children: ReactNode; arrow?: boolean; className?: string }) {
  const tone = value > 0 ? "text-up" : value < 0 ? "text-down" : "text-muted";
  return (
    <span className={cn("num", tone, className)}>
      {arrow && value !== 0 && <span aria-hidden="true">{value > 0 ? "▲" : "▼"} </span>}
      {children}
    </span>
  );
}

export function PctDelta({ value, arrow }: { value: number; arrow?: boolean }) {
  return (
    <Delta value={value} arrow={arrow}>
      {formatPct(value)}
    </Delta>
  );
}

export function SideBadge({ side, label }: { side: "buy" | "sell"; label: string }) {
  return (
    <span className={cn("rounded-sm px-1.5 py-0.5 text-[11px] font-semibold", side === "buy" ? "bg-up-bg text-up" : "bg-down-bg text-down")}>{label}</span>
  );
}

export function Tag({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "amber" }) {
  return (
    <span className={cn("whitespace-nowrap rounded-sm border px-1 py-px text-[10px] font-medium leading-4", tone === "amber" ? "border-amber/60 text-amber" : "border-line text-muted")}>{children}</span>
  );
}
