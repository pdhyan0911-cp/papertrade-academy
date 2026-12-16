"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { getInstrument } from "@/lib/market/instruments";
import type { AlertRow } from "@/lib/engine/alerts";
import { apiSend } from "./api-client";
import { Tag } from "./bits";
import { usePolled } from "./use-polled";

interface Props {
  selected: string;
  /** Latest price of the selected instrument, used to prefill the form. */
  price: number | null;
  onSelect: (symbol: string) => void;
  say: (kind: "ok" | "error", text: string) => void;
  onChanged: () => void;
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function AlertsTab({ selected, price, onSelect, say, onChanged }: Props) {
  const t = useT();
  const inst = getInstrument(selected);
  const list = usePolled<{ alerts: AlertRow[] }>("/api/alerts", 30_000);
  const [condition, setCondition] = useState<"above" | "below">("above");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start the price box at the current price whenever the instrument changes.
  const filledFor = useRef<string | null>(null);
  useEffect(() => {
    if (price !== null && filledFor.current !== selected) {
      filledFor.current = selected;
      setValue(formatPrice(price, inst?.decimals ?? 2, "en-US").replaceAll(",", ""));
    }
  }, [selected, price, inst]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(value);
    setBusy(true);
    setError(null);
    const res = await apiSend<{ ok: boolean; error?: string }>("POST", "/api/alerts", { symbol: selected, condition, price: n });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (!res.data.ok) return setError(res.data.error ?? "Could not create the alert.");
    say("ok", t("term.alerts.created"));
    list.reload();
  }

  async function cancel(id: string) {
    const res = await apiSend("DELETE", `/api/alerts/${id}`);
    if (res.ok) {
      say("ok", t("term.alerts.cancelledMsg"));
      list.reload();
      onChanged();
    } else say("error", res.error);
  }

  const alerts = list.data?.alerts ?? null;
  return (
    <div className="grid gap-6 p-4 md:grid-cols-[minmax(0,22rem)_1fr]">
      <form onSubmit={create} className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">{t("term.alerts.new", { symbol: inst?.ticker ?? selected })}</h3>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("term.alerts.new", { symbol: inst?.ticker ?? selected })}>
          {(["above", "below"] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={condition === c}
              onClick={() => setCondition(c)}
              className={cn("min-h-9 rounded-md border px-2 py-1.5 text-left text-[13px] leading-tight", condition === c ? "border-accent bg-raised font-medium" : "border-line text-muted hover:bg-raised")}
            >
              {t(c === "above" ? "term.alerts.above" : "term.alerts.below")}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-[13px] text-muted">
          {t("term.alerts.price")}
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="num h-10 rounded-md border border-line bg-bg px-3 text-sm text-ink"
            autoComplete="off"
          />
        </label>
        <button type="submit" disabled={busy || !(Number(value) > 0)} className="h-10 rounded-md bg-accent px-3 text-sm font-semibold text-accent-ink disabled:opacity-50">
          {t("term.alerts.create")}
        </button>
        {error && (
          <p role="alert" className="text-[13px] text-down">
            {error}
          </p>
        )}
        <p className="text-[12px] leading-snug text-muted">{t("term.alerts.note")}</p>
      </form>

      <div>
        {alerts && alerts.length === 0 && <p className="text-sm text-muted">{t("term.alerts.none")}</p>}
        <ul className="flex flex-col divide-y divide-line/60">
          {(alerts ?? []).map((a) => {
            const i = getInstrument(a.symbol);
            const dec = i?.decimals ?? 2;
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm" data-testid="alert-row">
                <button type="button" onClick={() => onSelect(a.symbol)} className="font-medium hover:underline">
                  {i?.ticker ?? a.symbol}
                </button>
                <span className="num text-muted">
                  {a.condition === "above" ? "≥" : "≤"} {formatPrice(a.price, dec)}
                </span>
                <Tag tone={a.status === "active" ? "muted" : a.status === "triggered" ? "amber" : "muted"}>{t(`term.alerts.${a.status}` as "term.alerts.active")}</Tag>
                <span className="text-[12px] text-faint">{fmtTime(a.triggeredAt ?? a.createdAt)}</span>
                {a.status === "active" && (
                  <button type="button" onClick={() => cancel(a.id)} className="ml-auto rounded-md border border-line px-2.5 py-1 text-[13px] text-muted hover:bg-raised hover:text-ink">
                    {t("term.alerts.cancel")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
