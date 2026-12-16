"use client";

import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { LocaleToggle } from "@/components/locale-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/cn";
import { formatMoney, formatPrice } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { HEADER_INDICES, getInstrument } from "@/lib/market/instruments";
import type { Portfolio } from "@/lib/engine/types";
import type { Quote, WalletCurrency } from "@/lib/market/types";
import { signOutAction } from "@/lib/auth/actions";
import { Delta, PctDelta } from "./bits";
import { NotificationsBell } from "./notifications-bell";

interface Props {
  name: string;
  currency: WalletCurrency;
  quotes: Record<string, Quote>;
  portfolio: Portfolio | null;
  selected: string;
  onSelect: (symbol: string) => void;
}

export function TopBar({ name, currency, quotes, portfolio, onSelect, selected }: Props) {
  const t = useT();
  const f = portfolio?.funds;
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-line bg-panel px-3 py-1.5">
      <Link href="/learn" className="flex items-center gap-2 text-ink" aria-label="PaperTrade Academy">
        <LogoMark size={24} />
      </Link>

      <nav className="hidden min-w-0 items-center gap-1 overflow-x-auto lg:flex" aria-label={t("term.indices")}>
        {HEADER_INDICES.map((sym, i) => {
          const inst = getInstrument(sym);
          const q = quotes[sym];
          if (!inst) return null;
          return (
            <button key={sym} type="button" onClick={() => onSelect(sym)} className={cn("shrink-0 items-baseline gap-2 rounded px-2 py-1 text-[13px] hover:bg-raised", i >= 3 ? "hidden 2xl:flex" : "flex", selected === sym && "bg-raised")}>
              <span className="font-medium">{inst.name}</span>
              <span className="num text-muted">{q ? formatPrice(q.price, inst.decimals) : "–"}</span>
              {q && <PctDelta value={q.changePct} />}
            </button>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-4">
        {f && (
          <dl className="hidden items-center gap-4 text-[13px] sm:flex">
            <div>
              <dt className="whitespace-nowrap text-[11px] text-muted">{t("term.funds.equity")}</dt>
              <dd className="num font-medium">{formatMoney(f.equity, currency, { decimals: 0 })}</dd>
            </div>
            <div>
              <dt className="whitespace-nowrap text-[11px] text-muted">{t("term.funds.available")}</dt>
              <dd className="num font-medium">{formatMoney(f.available, currency, { decimals: 0 })}</dd>
            </div>
            <div>
              <dt className="whitespace-nowrap text-[11px] text-muted">{t("term.funds.day")}</dt>
              <dd className="font-medium"><Delta value={f.dayPnl}>{formatMoney(f.dayPnl, currency, { sign: true, decimals: 0 })}</Delta></dd>
            </div>
          </dl>
        )}
        <div className="flex items-center gap-1.5">
          <Link href="/learn" className="hidden rounded-md px-2 py-2 text-sm text-muted hover:text-ink md:block">{t("term.learn")}</Link>
          <NotificationsBell />
          <LocaleToggle />
          <ThemeToggle />
          <form action={signOutAction}>
            <button type="submit" className="h-9 whitespace-nowrap rounded-md border border-line px-3 text-[13px] text-muted hover:text-ink" title={name}>
              {t("term.logout")}
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
