import type { Day } from "./booking";

export type DayState = "free" | "few" | "full" | "closed" | "later";
/** How a day reads on every calendar. `last` is the final date open for booking. */
export function dayState(d: Day, last: string): DayState {
  if (d.date > last) return "later";
  if (!d.open) return "closed";
  return d.slots.length > 3 ? "free" : d.slots.length ? "few" : "full";
}
export const DAY_LABEL: Record<DayState, string> = { free: "Free", few: "Few left", full: "Full", closed: "Closed", later: "Not open yet" };
/** Short enough for a phone. */
export const DAY_SHORT: Record<DayState, string> = { ...DAY_LABEL, few: "Few", later: "" };
