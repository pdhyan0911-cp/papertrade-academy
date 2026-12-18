"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { KIND_NOTES, KIND_ORDER, groupByMonth, type CalendarEvent, type EventKind, type Region } from "@/lib/calendar";
import { useT, type MsgKey } from "@/lib/i18n";

const dateFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const todayInIndia = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const never = () => () => {};

function clock(time: string, zone: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"} ${zone}`;
}

function Chip({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn("h-8 rounded-full border px-3 text-[13px] transition-colors", active ? "border-accent bg-accent/15 text-ink" : "border-line text-muted hover:text-ink")}
    >
      {children}
    </button>
  );
}

const KIND_DOT: Record<EventKind, string> = { central_bank: "bg-accent", inflation: "bg-amber", jobs: "bg-up", holiday: "bg-faint" };

export function CalendarView({ events }: { events: readonly CalendarEvent[] }) {
  const t = useT();
  const [region, setRegion] = useState<Region | "all">("all");
  const [kind, setKind] = useState<EventKind | "all">("all");
  // Unknown while rendering on the server, so the first browser render matches it; today's date after that.
  const today = useSyncExternalStore(never, todayInIndia, () => null);

  const shown = useMemo(
    () => events.filter((e) => (region === "all" || e.region === region) && (kind === "all" || e.kind === kind) && (!today || e.date >= today)),
    [events, region, kind, today],
  );
  const groups = useMemo(() => groupByMonth(shown), [shown]);
  const nextId = shown[0]?.id;

  return (
    <div>
      <div className="flex flex-col gap-3" role="group" aria-label="Filters">
        <div className="flex flex-wrap gap-2" data-testid="region-filter">
          {(["all", "US", "IN"] as const).map((r) => (
            <Chip key={r} active={region === r} onClick={() => setRegion(r)}>
              {t(`cal.region.${r}` as MsgKey)}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" data-testid="kind-filter">
          <Chip active={kind === "all"} onClick={() => setKind("all")}>
            {t("cal.kind.all")}
          </Chip>
          {KIND_ORDER.map((k) => (
            <Chip key={k} active={kind === k} onClick={() => setKind(k)} title={KIND_NOTES[k]}>
              {t(`cal.kind.${k}` as MsgKey)}
            </Chip>
          ))}
        </div>
        {kind !== "all" && <p className="text-[13px] text-muted">{KIND_NOTES[kind]}</p>}
      </div>

      {groups.length === 0 ? (
        <p className="mt-8 text-sm text-muted" data-testid="calendar-empty">
          {t("cal.empty")}
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-8" data-testid="calendar-list">
          {groups.map((g) => (
            <section key={g.month} aria-label={g.label}>
              <h3 className="sticky top-0 z-10 border-b border-line bg-bg/95 py-2 text-[15px] font-semibold backdrop-blur">{g.label}</h3>
              <ul className="divide-y divide-line">
                {g.events.map((e) => (
                  <li key={e.id} data-testid="event" data-kind={e.kind} data-region={e.region} data-date={e.date} className={cn("flex gap-3 px-3 py-3 sm:gap-5 sm:px-4", e.id === nextId && today && "rounded-md bg-raised/60")}>
                    <div className="w-20 shrink-0 text-[13px] sm:w-24">
                      <div className="num font-medium">{dateFmt.format(new Date(`${e.date}T00:00:00Z`))}</div>
                      {e.time && e.zone && <div className="num text-faint">{clock(e.time, e.zone)}</div>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", KIND_DOT[e.kind])} />
                        <span className="text-[15px] font-medium leading-snug">{e.title}</span>
                        <span className="rounded border border-line px-1.5 text-[11px] text-muted">{e.region === "US" ? "US" : "India"}</span>
                        {e.id === nextId && today && <span className="rounded bg-accent px-1.5 text-[11px] font-medium text-accent-ink">{t("cal.next")}</span>}
                      </div>
                      {e.note && <p className="mt-1 text-[13px] leading-relaxed text-muted">{e.note}</p>}
                      <a href={e.source.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[12px] text-faint hover:text-accent hover:underline">
                        {t("cal.source", { name: e.source.name })}
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
