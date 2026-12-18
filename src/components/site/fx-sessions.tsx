"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { fxSessions, type FxSessionId, type FxSessionState } from "@/lib/market/fx-sessions";
import { useLocale, type MsgKey } from "@/lib/i18n";

/** Changes once a minute. The server snapshot is null so the first browser render matches the server. */
function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 20_000);
  return () => clearInterval(id);
}
const minuteNow = () => Math.floor(Date.now() / 60_000);

const DAY = 1440;

function Band({ band, now, open }: { band: FxSessionState["bandUtc"]; now: number; open: boolean }) {
  const segs = band.end <= DAY ? [[band.start, band.end]] : [[band.start, DAY], [0, band.end - DAY]];
  return (
    <div className="relative h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
      {segs.map(([a, b]) => (
        <div
          key={a}
          className={cn("absolute inset-y-0 rounded-sm", open ? "bg-accent" : "bg-accent/35")}
          style={{ left: `${(a / DAY) * 100}%`, width: `${((b - a) / DAY) * 100}%` }}
        />
      ))}
      <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${(now / DAY) * 100}%` }} />
    </div>
  );
}

export function FxSessions() {
  const { locale, t } = useLocale();
  const minute = useSyncExternalStore(subscribe, minuteNow, () => null);
  const snap = minute === null ? null : fxSessions(new Date(minute * 60_000));

  const duration = (min: number) => {
    const d = Math.floor(min / 1440);
    const h = Math.floor((min % 1440) / 60);
    const m = min % 60;
    if (min >= 2880) return `${d}${t("fx.unit.d")} ${h}${t("fx.unit.h")}`;
    if (min >= 60) return `${Math.floor(min / 60)}${t("fx.unit.h")} ${m}${t("fx.unit.m")}`;
    return `${m}${t("fx.unit.m")}`;
  };
  const city = (id: FxSessionId) => t(`fx.city.${id}` as MsgKey);

  const utcNow = minute === null ? 0 : minute % DAY;

  return (
    <section className="mt-10" aria-labelledby="fx-sessions-h" data-testid="fx-sessions">
      <h2 id="fx-sessions-h" className="text-xl font-semibold">
        {t("fx.title")}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{t("fx.intro")}</p>

      {/* Reserve the height so the page does not jump once the clock appears. */}
      <div className="mt-4 min-h-[22rem] rounded-lg border border-line bg-panel p-4 sm:p-5">
        {snap && (
          <>
            <p className="flex items-center gap-2 text-[15px] font-medium" data-testid="fx-market-state">
              <span className={cn("h-2 w-2 rounded-full", snap.marketOpen ? "bg-up" : "bg-faint")} aria-hidden="true" />
              {snap.marketOpen ? t("fx.marketOpen") : t("fx.marketClosed")}
            </p>

            <ul className="mt-4 flex flex-col gap-4">
              {snap.sessions.map((s) => (
                <li key={s.id} data-testid={`fx-session-${s.id}`} data-open={s.open}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="font-medium">
                      {city(s.id)}{" "}
                      <span className="num text-[13px] font-normal text-muted">
                        {s.hours.open} – {s.hours.close}
                      </span>
                    </span>
                    <span className="num text-[13px] text-muted">{t("fx.local", { time: s.localTime })}</span>
                  </div>
                  <div className="mt-1.5">
                    <Band band={s.bandUtc} now={utcNow} open={s.open} />
                  </div>
                  <p className="mt-1.5 flex items-center gap-2 text-[13px]">
                    <span className={cn("rounded px-1.5 py-0.5 font-medium", s.open ? "bg-up/15 text-up" : "bg-raised text-muted")}>
                      {s.open ? t("fx.open") : t("fx.closed")}
                    </span>
                    <span className="num text-muted">{s.open ? t("fx.closesIn", { t: duration(s.changesInMin) }) : t("fx.opensIn", { t: duration(s.changesInMin) })}</span>
                  </p>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex justify-between text-[11px] text-faint" aria-hidden="true">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>24:00</span>
            </div>
            <p className="mt-0.5 text-[12px] text-faint">
              {t("fx.timeline")}. {t("fx.now")}: <span className="num">{String(Math.floor(utcNow / 60)).padStart(2, "0")}:{String(utcNow % 60).padStart(2, "0")} UTC</span>
            </p>

            {snap.overlap.length > 1 && (
              <p className="mt-4 rounded-md border border-line bg-raised px-3 py-2 text-[14px]" data-testid="fx-overlap">
                {snap.overlap.includes("london") && snap.overlap.includes("newyork")
                  ? t("fx.overlap.busy")
                  : t("fx.overlap.other", { names: new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(snap.overlap.map(city)) })}
              </p>
            )}
          </>
        )}
      </div>
      <p className="mt-2 text-[13px] text-muted">{t("fx.note")}</p>
    </section>
  );
}
