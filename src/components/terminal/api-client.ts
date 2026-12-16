export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** POST or DELETE JSON to one of our own endpoints and return a plain result, never throw. */
export async function apiSend<T = unknown>(method: "POST" | "DELETE", url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok) return { ok: false, error: data?.error ?? "Something went wrong. Try again." };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "No connection. Check your internet and try again." };
  }
}
