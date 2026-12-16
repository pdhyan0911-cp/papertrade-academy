"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import type { NotificationRow } from "@/lib/engine/alerts";
import { apiSend } from "./api-client";
import { usePolled } from "./use-polled";

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function NotificationsBell() {
  const t = useT();
  const state = usePolled<{ items: NotificationRow[]; unread: number }>("/api/notifications", 30_000);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = state.data?.unread ?? 0;
  const reload = state.reload;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead() {
    await apiSend("POST", "/api/notifications", { read: "all" });
    reload();
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={unread > 0 ? `${t("term.notif")}, ${t("term.notif.unread", { n: unread })}` : t("term.notif")}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
        data-testid="bell"
        className="relative flex h-9 w-9 items-center justify-center rounded-md border border-line text-muted hover:text-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
          <path d="M10 19a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span data-testid="bell-count" className="num absolute -right-1 -top-1 min-w-4 rounded-full bg-amber px-1 text-center text-[10px] font-bold leading-4 text-amber-ink">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div role="region" aria-label={t("term.notif")} className="fixed inset-x-2 top-14 z-40 rounded-lg border border-line bg-panel shadow-[var(--shadow)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[22rem]">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <h2 className="text-sm font-semibold">{t("term.notif")}</h2>
            {unread > 0 && (
              <button type="button" onClick={markRead} className="text-[13px] text-accent hover:underline">
                {t("term.notif.markRead")}
              </button>
            )}
          </div>
          {state.data && state.data.items.length === 0 && <p className="px-3 py-4 text-sm text-muted">{t("term.notif.none")}</p>}
          <ul className="max-h-80 overflow-y-auto">
            {(state.data?.items ?? []).map((n) => (
              <li key={n.id} className={cn("border-b border-line/60 px-3 py-2 last:border-b-0", !n.read && "bg-raised")} data-testid="notification">
                <p className="text-sm font-medium">{n.title}</p>
                <p className="text-[13px] text-muted">{n.body}</p>
                <p className="mt-0.5 text-[11px] text-faint">{when(n.createdAt)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
