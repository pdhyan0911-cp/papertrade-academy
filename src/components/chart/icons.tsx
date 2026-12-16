import type { ReactNode } from "react";
import type { DrawingKind } from "./model";

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const icons = {
  cursor: (
    <Icon>
      <path d="M5 3.5 19 10l-6.2 2L10.5 19z" />
    </Icon>
  ),
  trend: (
    <Icon>
      <path d="M5 18 19 6" />
      <circle cx="5" cy="18" r="1.8" />
      <circle cx="19" cy="6" r="1.8" />
    </Icon>
  ),
  ray: (
    <Icon>
      <path d="M5 17 21 7" />
      <circle cx="5" cy="17" r="1.8" />
      <path d="m17 5.5 4 1.5-1.5 4" />
    </Icon>
  ),
  hline: (
    <Icon>
      <path d="M3 12h18" />
      <circle cx="12" cy="12" r="1.8" />
    </Icon>
  ),
  vline: (
    <Icon>
      <path d="M12 3v18" />
      <circle cx="12" cy="12" r="1.8" />
    </Icon>
  ),
  rect: (
    <Icon>
      <rect x="5" y="7" width="14" height="10" rx="1" />
    </Icon>
  ),
  fib: (
    <Icon>
      <path d="M3 5h18M3 10h18M3 15h18M3 20h18" />
      <path d="M7 19 17 6" strokeDasharray="2 2.5" />
    </Icon>
  ),
  text: (
    <Icon>
      <path d="M6 6.5h12M12 6.5V19M9.5 19h5" />
    </Icon>
  ),
  measure: (
    <Icon>
      <path d="m4 15.5 11.5-11.5 4.5 4.5L8.5 20z" />
      <path d="m8 12 2 2M11 9l1.5 1.5M14 6l2 2" />
    </Icon>
  ),
  trash: (
    <Icon>
      <path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 11v5M13.5 11v5" />
    </Icon>
  ),
  indicators: (
    <Icon>
      <path d="m3 16 5-6 4 4 5-8 4 5" />
    </Icon>
  ),
  candles: (
    <Icon>
      <path d="M7 4v3M7 14v4M17 6v2M17 15v3" />
      <rect x="5" y="7" width="4" height="7" rx="0.5" />
      <rect x="15" y="8" width="4" height="7" rx="0.5" />
    </Icon>
  ),
  magnet: (
    <Icon>
      <path d="M6 4v7a6 6 0 0 0 12 0V4M6 8h4M14 8h4" />
    </Icon>
  ),
  fit: (
    <Icon>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </Icon>
  ),
  camera: (
    <Icon>
      <path d="M4 8h3l1.8-2.5h6.4L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </Icon>
  ),
  expand: (
    <Icon>
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </Icon>
  ),
  shrink: (
    <Icon>
      <path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7" />
    </Icon>
  ),
  eye: (
    <Icon size={16}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </Icon>
  ),
  eyeOff: (
    <Icon size={16}>
      <path d="M3 3l18 18M10.6 6a9 9 0 0 1 1.4-.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.7 3.5M6.5 7.5A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </Icon>
  ),
  close: (
    <Icon size={16}>
      <path d="m6 6 12 12M18 6 6 18" />
    </Icon>
  ),
  search: (
    <Icon size={16}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Icon>
  ),
  sliders: (
    <Icon size={16}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </Icon>
  ),
} as const;

export const TOOL_ICON: Record<DrawingKind, ReactNode> = {
  trend: icons.trend,
  ray: icons.ray,
  hline: icons.hline,
  vline: icons.vline,
  rect: icons.rect,
  fib: icons.fib,
  text: icons.text,
  measure: icons.measure,
};
