/** The instrument shown on the chart, remembered in this browser. */
const KEY = "pt_selected_v1";
const listeners = new Set<() => void>();
let current: string | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function getSelected(fallback: string): string {
  if (current === null) current = read();
  return current && /^[A-Z0-9_-]+:[A-Z0-9._-]+$/.test(current) ? current : fallback;
}

export function setSelected(symbol: string): void {
  current = symbol;
  try {
    localStorage.setItem(KEY, symbol);
  } catch {
    /* ignore blocked storage */
  }
  listeners.forEach((l) => l());
}

export function subscribeSelected(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
