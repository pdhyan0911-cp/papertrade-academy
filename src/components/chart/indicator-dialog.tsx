"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { GROUP_LABEL, INDICATOR_BY_ID, defaultParams, searchIndicators, type Group } from "@/lib/indicators/catalog";
import { useT, type MsgKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { INDICATOR_COLORS } from "./controller";
import { icons } from "./icons";
import { MAX_INDICATORS, newId, type IndicatorInstance } from "./model";

const GROUPS: (Group | "all")[] = ["all", "trend", "momentum", "volatility", "volume"];
const GROUP_KEY: Record<Group | "all", MsgKey> = {
  all: "chart.group.all",
  trend: "chart.group.trend",
  momentum: "chart.group.momentum",
  volatility: "chart.group.volatility",
  volume: "chart.group.volume",
};

/** Lowest colour slot nobody is using; once all six are taken, start sharing. */
export function pickSlot(list: IndicatorInstance[]): number {
  const used = new Set(list.map((i) => i.slot % 6));
  for (let s = 0; s < 6; s++) if (!used.has(s)) return s;
  return list.length % 6;
}

export function IndicatorDialog({
  open,
  onClose,
  value,
  onChange,
  dark,
}: {
  open: boolean;
  onClose: () => void;
  value: IndicatorInstance[];
  onChange: (next: IndicatorInstance[]) => void;
  dark: boolean;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group | "all">("all");
  const [editing, setEditing] = useState<string | null>(null);
  const palette = INDICATOR_COLORS[dark ? "dark" : "light"];

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const results = useMemo(() => searchIndicators(query).filter((d) => group === "all" || d.group === group), [query, group]);
  const full = value.length >= MAX_INDICATORS;

  const add = (id: string) => {
    if (full) return;
    const def = INDICATOR_BY_ID[id];
    onChange([...value, { uid: newId("i"), id, params: defaultParams(def), slot: pickSlot(value), visible: true }]);
  };
  const patch = (uid: string, fn: (i: IndicatorInstance) => IndicatorInstance) => onChange(value.map((i) => (i.uid === uid ? fn(i) : i)));

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="ind-title"
      className="m-auto h-[min(640px,88dvh)] w-[min(560px,94vw)] rounded-lg border border-line bg-panel p-0 text-ink shadow-[var(--shadow)] backdrop:bg-black/50"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id="ind-title" className="text-base font-semibold">
            {t("chart.indicators")}
          </h2>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink">
            {icons.close}
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-line px-4 py-3">
          <label className="relative block">
            <span className="sr-only">{t("chart.indicators.search")}</span>
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint">{icons.search}</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("chart.indicators.search")}
              className="h-10 w-full rounded-md border border-line bg-bg pl-9 pr-3 text-sm placeholder:text-faint focus-visible:outline-accent"
              autoComplete="off"
            />
          </label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("chart.indicators")}>
            {GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                aria-pressed={group === g}
                className={cn(
                  "h-8 rounded-md border px-3 text-[13px] transition-colors",
                  group === g ? "border-accent bg-raised text-ink" : "border-line text-muted hover:bg-raised hover:text-ink",
                )}
              >
                {t(GROUP_KEY[g])}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {value.length > 0 && (
            <section className="border-b border-line px-4 py-3">
              <h3 className="mb-2 text-[13px] font-medium text-muted">{t("chart.indicators.active")}</h3>
              <ul className="flex flex-col gap-1.5">
                {value.map((inst) => {
                  const def = INDICATOR_BY_ID[inst.id];
                  const isOpen = editing === inst.uid;
                  return (
                    <li key={inst.uid} className="rounded-md border border-line">
                      <div className="flex items-center gap-2 px-2.5 py-2">
                        <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: palette[inst.slot % palette.length] }} aria-hidden="true" />
                        <span className={cn("min-w-0 flex-1 truncate text-sm", !inst.visible && "text-faint line-through")}>{def.name}</span>
                        {def.params.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setEditing(isOpen ? null : inst.uid)}
                            aria-expanded={isOpen}
                            aria-label={`${def.name}: ${t("chart.indicators")}`}
                            className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink"
                          >
                            {icons.sliders}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => patch(inst.uid, (i) => ({ ...i, visible: !i.visible }))}
                          aria-label={inst.visible ? t("chart.indicators.hide") : t("chart.indicators.show")}
                          className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink"
                        >
                          {inst.visible ? icons.eye : icons.eyeOff}
                        </button>
                        <button
                          type="button"
                          onClick={() => onChange(value.filter((i) => i.uid !== inst.uid))}
                          aria-label={`${t("chart.indicators.remove")} ${def.name}`}
                          className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-down"
                        >
                          {icons.close}
                        </button>
                      </div>
                      {isOpen && (
                        <div className="grid grid-cols-2 gap-3 border-t border-line px-3 py-3 sm:grid-cols-3">
                          {def.params.map((prm) => (
                            <label key={prm.key} className="flex flex-col gap-1 text-xs text-muted">
                              {prm.label}
                              <input
                                type="number"
                                inputMode="decimal"
                                min={prm.min}
                                max={prm.max}
                                step={prm.step ?? 1}
                                value={inst.params[prm.key] ?? prm.default}
                                onChange={(e) => {
                                  const n = e.target.valueAsNumber;
                                  if (Number.isFinite(n)) patch(inst.uid, (i) => ({ ...i, params: { ...i.params, [prm.key]: n } }));
                                }}
                                className="num h-9 rounded-md border border-line bg-bg px-2 text-sm text-ink focus-visible:outline-accent"
                              />
                            </label>
                          ))}
                          <button
                            type="button"
                            onClick={() => patch(inst.uid, (i) => ({ ...i, params: defaultParams(def) }))}
                            className="col-span-full justify-self-start text-xs text-accent underline-offset-4 hover:underline"
                          >
                            {t("chart.param.reset")}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {full && <p className="mt-2 text-xs text-muted">{t("chart.indicators.limit")}</p>}
            </section>
          )}

          <ul className="flex flex-col px-2 py-2">
            {results.map((def) => (
              <li key={def.id} className="flex items-start gap-3 rounded-md px-2 py-2 hover:bg-raised">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{def.name}</div>
                  <div className="mt-0.5 text-xs leading-snug text-muted">{def.summary}</div>
                  <div className="mt-1 text-xs text-faint">{GROUP_LABEL[def.group]}</div>
                </div>
                <button
                  type="button"
                  onClick={() => add(def.id)}
                  disabled={full}
                  aria-label={`${t("chart.indicators.add")} ${def.name}`}
                  className="h-8 shrink-0 rounded-md border border-line px-3 text-[13px] hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {t("chart.indicators.add")}
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">{t("chart.indicators.none")}</li>}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
