/** The studio runs on Lagos time (UTC+1, no daylight saving). */
export const TZ = "Africa/Lagos";
const OFFSET = "+01:00";

export const at = (date: string, time: string) => new Date(`${date}T${time}:00${OFFSET}`);
export const dayKey = (d: Date | string | number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(d));
export const addDays = (date: string, n: number) => dayKey(at(date, "12:00").getTime() + n * 864e5);
export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o });
  return (d: Date | string | number) => f.format(new Date(d));
};
export const fmtTime = fmt({ hour: "2-digit", minute: "2-digit", hour12: false });
export const fmtDay = fmt({ weekday: "short", day: "numeric", month: "short" });
export const fmtLong = fmt({ weekday: "long", day: "numeric", month: "long" });
export const fmtDate = fmt({ day: "numeric", month: "short", year: "numeric" });

export const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
export const duration = (m: number) => {
  const h = Math.floor(m / 60), r = m % 60;
  return [h ? `${h} hr` : "", r ? `${r} min` : ""].filter(Boolean).join(" ");
};
/** "today", "tomorrow" or a short date, in studio time. */
export function relativeDay(d: Date | string) {
  const k = dayKey(d), today = dayKey(Date.now());
  return k === today ? "today" : k === addDays(today, 1) ? "tomorrow" : `on ${fmtDay(d)}`;
}
