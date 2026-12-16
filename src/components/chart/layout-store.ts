import { DEFAULT_LAYOUT, loadLayout, saveLayout, type Layout } from "./model";

/**
 * The saved chart layout as a tiny external store, so every chart on the page
 * (and every open tab) sees the same indicators, style and drawings.
 */
let current: Layout | null = null;
const listeners = new Set<() => void>();

function ensure(): Layout {
  if (current === null) current = loadLayout();
  return current;
}

export function getLayoutSnapshot(): Layout {
  return ensure();
}

export function getServerLayout(): Layout {
  return DEFAULT_LAYOUT;
}

export function subscribeLayout(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === "pt_chart_layout_v1") {
      current = loadLayout();
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function updateLayout(fn: (l: Layout) => Layout): void {
  current = fn(ensure());
  saveLayout(current);
  listeners.forEach((l) => l());
}
