import type { CanvasRenderingTarget2D } from "fancy-canvas";
import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from "lightweight-charts";
import {
  distanceToRect,
  distanceToSegment,
  fibLevels,
  formatDuration,
  measure,
  rayEnd,
  rectOf,
  type XY,
} from "./geometry";
import type { Drawing, DrawPoint } from "./model";

export interface ChartTheme {
  panel: string;
  text: string;
  muted: string;
  line: string;
  up: string;
  down: string;
  accent: string;
}

/** What the primitive needs from the chart that owns it. */
export interface DrawingHost {
  drawings(): Drawing[];
  /** A drawing still being placed, shown as a live preview. */
  preview(): Drawing | null;
  selectedId(): string | null;
  toXY(point: DrawPoint): XY | null;
  decimals(): number;
  barSeconds(): number;
  theme(): ChartTheme;
}

export interface Hit {
  id: string;
  /** Index of the grabbed end point, or null when the body of the drawing was grabbed. */
  handle: number | null;
}

const HANDLE_RADIUS = 5;

export class DrawingsPrimitive implements ISeriesPrimitive<Time> {
  private requestUpdate: (() => void) | null = null;
  private size = { w: 0, h: 0 };

  constructor(private host: DrawingHost) {}

  attached(param: SeriesAttachedParameter<Time>): void {
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.requestUpdate = null;
  }

  redraw(): void {
    this.requestUpdate?.();
  }

  updateAllViews(): void {}

  paneViews(): readonly IPrimitivePaneView[] {
    return [{ zOrder: () => "top", renderer: () => this.renderer }];
  }

  private renderer: IPrimitivePaneRenderer = {
    draw: (target: CanvasRenderingTarget2D) => {
      target.useMediaCoordinateSpace(({ context, mediaSize }) => {
        this.size = { w: mediaSize.width, h: mediaSize.height };
        const selected = this.host.selectedId();
        for (const d of this.host.drawings()) this.drawOne(context, d, d.id === selected, false);
        const p = this.host.preview();
        if (p) this.drawOne(context, p, false, true);
      });
    },
  };

  // ------------------------------------------------------------ hit testing

  findAt(x: number, y: number, tolerance: number): Hit | null {
    const list = this.host.drawings();
    const selected = this.host.selectedId();
    // Handles of the selected drawing win over everything else.
    const sel = list.find((d) => d.id === selected);
    if (sel) {
      const pts = this.pixels(sel);
      for (let i = 0; i < pts.length; i++) {
        if (Math.hypot(pts[i].x - x, pts[i].y - y) <= tolerance + 2) return { id: sel.id, handle: i };
      }
    }
    // Later drawings sit on top, so test them first.
    for (let i = list.length - 1; i >= 0; i--) {
      if (this.distance(list[i], { x, y }) <= tolerance) return { id: list[i].id, handle: null };
    }
    return null;
  }

  private pixels(d: Drawing): XY[] {
    const out: XY[] = [];
    for (const p of d.points) {
      const xy = this.host.toXY(p);
      if (xy) out.push(xy);
    }
    return out.length === d.points.length ? out : [];
  }

  private distance(d: Drawing, p: XY): number {
    const pts = this.pixels(d);
    if (pts.length === 0) return Infinity;
    const { w, h } = this.size;
    switch (d.kind) {
      case "trend":
        return distanceToSegment(p, pts[0], pts[1]);
      case "ray":
        return distanceToSegment(p, pts[0], rayEnd(pts[0], pts[1], w, h));
      case "hline":
        return Math.abs(p.y - pts[0].y);
      case "vline":
        return Math.abs(p.x - pts[0].x);
      case "rect":
        return distanceToRect(p, rectOf(pts[0], pts[1]), true);
      case "measure":
        return distanceToRect(p, rectOf(pts[0], pts[1]), true);
      case "fib": {
        const left = Math.min(pts[0].x, pts[1].x);
        const right = Math.max(pts[0].x, pts[1].x);
        let best = distanceToSegment(p, pts[0], pts[1]);
        for (const l of fibLevels(d.points[0].p, d.points[1].p)) {
          const y = this.host.toXY({ t: d.points[0].t, p: l.price })?.y;
          if (y === undefined) continue;
          best = Math.min(best, distanceToSegment(p, { x: left, y }, { x: right, y }));
        }
        return best;
      }
      case "text":
        return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) < 60 && Math.abs(p.y - pts[0].y) < 14 ? 0 : Infinity;
    }
  }

  // ------------------------------------------------------------ drawing

  private drawOne(ctx: CanvasRenderingContext2D, d: Drawing, selected: boolean, preview: boolean): void {
    const pts = this.pixels(d);
    if (pts.length === 0) return;
    const theme = this.host.theme();
    const { w, h } = this.size;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = d.color;
    ctx.fillStyle = d.color;
    ctx.lineWidth = selected ? 2.5 : 1.75;
    if (preview) ctx.setLineDash([5, 4]);

    switch (d.kind) {
      case "trend":
        line(ctx, pts[0], pts[1]);
        break;
      case "ray":
        line(ctx, pts[0], rayEnd(pts[0], pts[1], w, h));
        break;
      case "hline": {
        line(ctx, { x: 0, y: pts[0].y }, { x: w, y: pts[0].y });
        this.tag(ctx, this.price(d.points[0].p), { x: w - 4, y: pts[0].y }, d.color, theme, "right");
        break;
      }
      case "vline":
        line(ctx, { x: pts[0].x, y: 0 }, { x: pts[0].x, y: h });
        break;
      case "rect": {
        const r = rectOf(pts[0], pts[1]);
        ctx.globalAlpha = 0.14;
        ctx.fillRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
        ctx.globalAlpha = 1;
        ctx.strokeRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
        break;
      }
      case "fib":
        this.drawFib(ctx, d, pts, theme);
        break;
      case "text": {
        const label = d.text || "Note";
        ctx.font = "500 12px 'IBM Plex Sans', system-ui, sans-serif";
        const width = ctx.measureText(label).width + 14;
        ctx.fillStyle = theme.panel;
        ctx.globalAlpha = 0.92;
        roundRect(ctx, pts[0].x, pts[0].y - 11, width, 22, 4);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.stroke();
        ctx.fillStyle = theme.text;
        ctx.textBaseline = "middle";
        ctx.fillText(label, pts[0].x + 7, pts[0].y);
        break;
      }
      case "measure":
        this.drawMeasure(ctx, d, pts, theme);
        break;
    }

    if (selected) {
      ctx.setLineDash([]);
      ctx.lineWidth = 2;
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, HANDLE_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = theme.panel;
        ctx.fill();
        ctx.strokeStyle = d.color;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private price(p: number): string {
    return p.toFixed(this.host.decimals());
  }

  private tag(ctx: CanvasRenderingContext2D, text: string, at: XY, color: string, theme: ChartTheme, align: "left" | "right") {
    ctx.save();
    ctx.setLineDash([]);
    ctx.font = "500 11px 'IBM Plex Mono', ui-monospace, monospace";
    ctx.textBaseline = "middle";
    const width = ctx.measureText(text).width + 10;
    const x = align === "right" ? at.x - width : at.x;
    ctx.fillStyle = theme.panel;
    ctx.globalAlpha = 0.92;
    roundRect(ctx, x, at.y - 9, width, 18, 3);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = theme.text;
    ctx.fillText(text, x + 5, at.y);
    ctx.restore();
  }

  private drawFib(ctx: CanvasRenderingContext2D, d: Drawing, pts: XY[], theme: ChartTheme): void {
    const left = Math.min(pts[0].x, pts[1].x);
    const right = Math.max(pts[0].x, pts[1].x);
    const levels = fibLevels(d.points[0].p, d.points[1].p);
    const ys = levels.map((l) => this.host.toXY({ t: d.points[0].t, p: l.price })?.y ?? 0);

    // Soft bands between neighbouring levels, then the level lines on top.
    ctx.save();
    ctx.globalAlpha = 0.06;
    for (let i = 0; i < levels.length - 1; i++) {
      if (i % 2 === 0) ctx.fillRect(left, Math.min(ys[i], ys[i + 1]), right - left, Math.abs(ys[i + 1] - ys[i]));
    }
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 1;
    ctx.font = "500 11px 'IBM Plex Mono', ui-monospace, monospace";
    ctx.textBaseline = "bottom";
    levels.forEach((l, i) => {
      ctx.globalAlpha = l.level === 0 || l.level === 1 ? 0.95 : 0.6;
      line(ctx, { x: left, y: ys[i] }, { x: right, y: ys[i] });
      ctx.globalAlpha = 1;
      ctx.fillStyle = theme.muted;
      ctx.fillText(`${l.level} (${this.price(l.price)})`, left + 4, ys[i] - 2);
    });
    ctx.restore();

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.globalAlpha = 0.7;
    line(ctx, pts[0], pts[1]);
    ctx.restore();
  }

  private drawMeasure(ctx: CanvasRenderingContext2D, d: Drawing, pts: XY[], theme: ChartTheme): void {
    const m = measure(d.points[0], d.points[1], this.host.barSeconds());
    const tone = m.priceChange >= 0 ? theme.up : theme.down;
    const r = rectOf(pts[0], pts[1]);
    ctx.save();
    ctx.fillStyle = tone;
    ctx.strokeStyle = tone;
    ctx.globalAlpha = 0.13;
    ctx.fillRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
    ctx.restore();

    const sign = m.priceChange >= 0 ? "+" : "";
    const pct = m.percent === null ? "" : ` (${sign}${m.percent.toFixed(2)}%)`;
    const text = `${sign}${m.priceChange.toFixed(this.host.decimals())}${pct}  ${m.bars} bars, ${formatDuration(m.seconds)}`;
    this.tag(ctx, text, { x: (r.left + r.right) / 2 - 4, y: r.top - 14 < 12 ? r.bottom + 14 : r.top - 14 }, tone, theme, "left");
  }
}

function line(ctx: CanvasRenderingContext2D, a: XY, b: XY) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
