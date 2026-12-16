"use client";

import { useCallback, useEffect, useState } from "react";

interface State<T> {
  url: string | null;
  data: T | null;
  error: string | null;
}

/**
 * GET a JSON endpoint now and then every `ms` while the tab is visible.
 * Data from a previous url is never shown for a new one.
 */
export function usePolled<T>(url: string | null, ms: number) {
  const [state, setState] = useState<State<T>>({ url: null, data: null, error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!url) return;
    let dead = false;
    const run = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(url, { cache: "no-store" });
        const body = await res.json().catch(() => null);
        if (dead) return;
        if (res.ok) setState({ url, data: body as T, error: null });
        else setState((s) => ({ url, data: s.url === url ? s.data : null, error: (body as { error?: string } | null)?.error ?? "Request failed" }));
      } catch {
        if (!dead) setState((s) => ({ url, data: s.url === url ? s.data : null, error: "offline" }));
      }
    };
    void run();
    const id = setInterval(run, ms);
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      dead = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url, ms, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = state.url === url;
  return { data: current ? state.data : null, error: current ? state.error : null, reload };
}
