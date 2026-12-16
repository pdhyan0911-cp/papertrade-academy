import { EMPTY_PROGRESS, PROGRESS_KEY, loadProgress, saveProgress, type Progress } from "./progress";

/** The saved progress as an external store, shared by every component and open tab. */
let current: Progress | null = null;
const listeners = new Set<() => void>();

export function getProgress(): Progress {
  if (current === null) current = loadProgress();
  return current;
}
export const getServerProgress = (): Progress => EMPTY_PROGRESS;

export function subscribeProgress(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === PROGRESS_KEY) {
      current = loadProgress();
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function updateProgress(fn: (p: Progress) => Progress): void {
  const next = fn(getProgress());
  if (next === current) return;
  current = next;
  saveProgress(next);
  listeners.forEach((l) => l());
}
