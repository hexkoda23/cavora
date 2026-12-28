/** Calls the site's own API and turns failures into a readable message. */
export async function api<T = { ok: true }>(path: string, data?: unknown, method = data === undefined ? "GET" : "POST"): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/${path}`, { method, headers: data === undefined ? undefined : { "Content-Type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
  } catch {
    throw new Error("You seem to be offline. Check your connection and try again.");
  }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error ?? "Something went wrong. Please try again."), { status: r.status });
  return out;
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const KEY = "cavora-design";
export const saveDesign = (d: unknown) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
export const loadDesign = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
