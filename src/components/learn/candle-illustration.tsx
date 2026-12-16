import type { Candle } from "@/lib/market/types";

interface Props {
  candles: Candle[];
  /** Index range (inclusive) to highlight, e.g. the candles that form the pattern. */
  highlight?: [from: number, to: number];
  label: string;
  className?: string;
  height?: number;
}

/**
 * A small static candlestick drawing. Server-renderable, no scripts.
 * Colours follow the site's market colours; the highlight uses the amber "paper" accent.
 */
export function CandleIllustration({ candles, highlight, label, className, height = 150 }: Props) {
  const n = candles.length;
  const slot = 34;
  const padX = 14;
  const padY = 12;
  const width = padX * 2 + n * slot;
  const hi = Math.max(...candles.map((c) => c.high));
  const lo = Math.min(...candles.map((c) => c.low));
  const span = hi - lo || 1;
  const y = (price: number) => padY + ((hi - price) / span) * (height - padY * 2);
  const bodyW = 14;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className={className}
      style={{ display: "block", margin: "0 auto", width: "100%", height: "auto", maxWidth: width * 1.6 }}
    >
      <title>{label}</title>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={0} x2={width} y1={padY + f * (height - padY * 2)} y2={padY + f * (height - padY * 2)} stroke="var(--grid)" strokeWidth={1} />
      ))}
      {highlight && (
        <rect
          x={padX + highlight[0] * slot - 1}
          y={2}
          width={(highlight[1] - highlight[0]) * slot + bodyW + 6}
          height={height - 4}
          rx={4}
          fill="var(--amber)"
          fillOpacity={0.12}
          stroke="var(--amber)"
          strokeOpacity={0.7}
          strokeDasharray="4 3"
        />
      )}
      {candles.map((c, i) => {
        const cx = padX + i * slot + bodyW / 2 + 2;
        const up = c.close >= c.open;
        const colour = up ? "var(--up)" : "var(--down)";
        const top = y(Math.max(c.open, c.close));
        const bottom = y(Math.min(c.open, c.close));
        return (
          <g key={i}>
            <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke={colour} strokeWidth={1.6} strokeLinecap="round" />
            <rect x={cx - bodyW / 2} y={top} width={bodyW} height={Math.max(1.6, bottom - top)} rx={1.5} fill={colour} />
          </g>
        );
      })}
    </svg>
  );
}

/** One green and one red candle with every part named. Pure teaching diagram. */
export function CandleAnatomy({ className }: { className?: string }) {
  const text = { fill: "currentColor", fontSize: 14, fontFamily: "var(--font-sans)" } as const;
  const line = { stroke: "currentColor", strokeOpacity: 0.45, strokeWidth: 1 } as const;
  return (
    <svg
      viewBox="0 0 420 210"
      role="img"
      aria-label="Two candles. The green candle closed above its open: from the top, the high, upper shadow, body from close down to open, lower shadow, and the low. The red candle closed below its open, so its body runs from open down to close."
      className={className}
      style={{ width: "100%", height: "auto", maxWidth: 560 }}
    >
      <title>Anatomy of a candlestick</title>
      {/* green candle */}
      <line x1={90} x2={90} y1={18} y2={192} stroke="var(--up)" strokeWidth={2} />
      <rect x={72} y={62} width={36} height={86} rx={2} fill="var(--up)" />
      <text x={90} y={206} textAnchor="middle" {...text}>
        Up
      </text>
      <line x1={112} x2={154} y1={18} y2={18} {...line} />
      <text x={158} y={22} {...text}>High: top of the upper shadow</text>
      <line x1={112} x2={154} y1={62} y2={62} {...line} />
      <text x={158} y={66} {...text}>Close: where the period ended</text>
      <line x1={112} x2={154} y1={105} y2={105} {...line} />
      <text x={158} y={109} {...text}>Body: the move from open to close</text>
      <line x1={112} x2={154} y1={148} y2={148} {...line} />
      <text x={158} y={152} {...text}>Open: where the period started</text>
      <line x1={112} x2={154} y1={192} y2={192} {...line} />
      <text x={158} y={196} {...text}>Low: bottom of the lower shadow</text>
      {/* red candle */}
      <line x1={30} x2={30} y1={40} y2={170} stroke="var(--down)" strokeWidth={2} />
      <rect x={14} y={70} width={32} height={60} rx={2} fill="var(--down)" />
      <text x={30} y={206} textAnchor="middle" {...text}>
        Down
      </text>
    </svg>
  );
}
