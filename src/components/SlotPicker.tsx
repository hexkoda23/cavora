"use client";
import { useEffect, useRef, useState } from "react";
import type { Day } from "@/lib/booking";
import { api, message } from "@/lib/client";
import { DAY_LABEL, DAY_SHORT, dayState } from "@/lib/days";
import { addDays, at, dayKey, duration, fmtLong, fmtTime } from "@/lib/time";

const part = (iso: string) => { const h = +fmtTime(iso).slice(0, 2); return h < 12 ? "Morning" : h < 16 ? "Afternoon" : "Evening"; };
const wd = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }), mo = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/** Free times long enough for every chosen service, or for the visit being moved (`except`). */
export function SlotPicker({ services = [], minutes = 0, value, onChange, horizon, except = "", stale = 0, start }: { services?: string[]; minutes?: number; value: string | null; onChange: (iso: string | null, short?: boolean) => void; horizon: number; except?: string; stale?: number; start?: string }) {
  const today = dayKey(Date.now()), last = addDays(today, horizon), asked = start && start >= today && start <= last ? start : null;
  // A day chosen on the free days calendar opens in its own fortnight.
  const [from, setFrom] = useState(() => { let f = today; while (asked && addDays(f, 14) <= asked) f = addDays(f, 14); return f; }), [days, setDays] = useState<Day[] | null>(null), [day, setDay] = useState<string | null>(asked), [err, setErr] = useState("");
  const [tries, setTries] = useState(0), [busy, setBusy] = useState(true), ids = services.join(","), now = useRef({ value, onChange }), shown = useRef("");
  now.current = { value, onChange };
  useEffect(() => {
    let live = true; setErr(""); setBusy(true);
    // Other services keep the same dates on screen while the free times are worked out again.
    if (shown.current !== from) setDays(null); shown.current = from;
    api<{ days: Day[] }>(`availability?services=${encodeURIComponent(ids)}&from=${from}&days=14${except ? `&except=${except}` : ""}`)
      .then((r) => { if (!live) return; setBusy(false); setDays(r.days);
        const v = now.current.value; if (v && !r.days.some((x) => x.slots.includes(v))) now.current.onChange(null, true);
        setDay((d) => (d && r.days.some((x) => x.date === d && x.slots.length) ? d : r.days.find((x) => x.slots.length)?.date ?? null)); })
      .catch((e) => live && setErr(message(e)));
    return () => { live = false; };
  }, [ids, from, except, stale, tries]);
  // Quietly follows the diary, so a day that fills up while someone is choosing shows as full.
  useEffect(() => {
    const again = () => { if (!document.hidden) api<{ days: Day[] }>(`availability?services=${encodeURIComponent(ids)}&from=${from}&days=14${except ? `&except=${except}` : ""}`).then((r) => { if (live) setDays(r.days); }).catch(() => {}); };
    let live = true; const t = setInterval(again, 60_000); document.addEventListener("visibilitychange", again);
    return () => { live = false; clearInterval(t); document.removeEventListener("visibilitychange", again); };
  }, [ids, from, except]);
  const cur = days?.find((d) => d.date === day), groups = ["Morning", "Afternoon", "Evening"].map((g) => [g, cur?.slots.filter((s) => part(s) === g) ?? []] as const).filter(([, s]) => s.length);
  const go = (n: number) => { setFrom(addDays(from, n)); setDay(null); onChange(null); };
  return (
    <div className="slots">
      <div className="weeks">
        <button type="button" className="round" disabled={from <= today} onClick={() => go(-14)} aria-label="Earlier dates">←</button>
        <b>{fmtLong(at(from, "12:00")).replace(/^\w+ /, "")} to {fmtLong(at(addDays(from, 13), "12:00")).replace(/^\w+ /, "")}</b>
        <button type="button" className="round" disabled={addDays(from, 14) > addDays(today, horizon)} onClick={() => go(14)} aria-label="Later dates">→</button>
      </div>
      {err ? <p className="error" role="alert">{err} <button type="button" className="link" onClick={() => setTries(tries + 1)}>Try again</button></p> : (
        <div className="days" aria-busy={busy}>
          {(days ?? Array.from({ length: 14 }, (_, i) => ({ date: addDays(from, i), slots: [], open: true }))).map((d) => {
            const u = new Date(`${d.date}T12:00:00Z`), s = days ? dayState(d, last) : null;
            return <button type="button" key={d.date} className={s ?? ""} disabled={!d.slots.length} aria-pressed={d.date === day} onClick={() => { setDay(d.date); onChange(null); }} aria-label={`${fmtLong(at(d.date, "12:00"))}${s ? `, ${DAY_LABEL[s].toLowerCase()}` : ""}`}><span>{wd.format(u)}</span><b>{u.getUTCDate()}</b><span>{mo.format(u)}</span><small>{(s && DAY_SHORT[s]) || "\u00a0"}</small></button>;
          })}
        </div>
      )}
      {days && !busy && !cur && !err && <p className="quiet">{services.length > 1 ? `No day in these two weeks has ${duration(minutes)} free in one go. Try later dates, or book some of these as a separate visit.` : "No free times in these two weeks. Try later dates."}</p>}
      {groups.map(([g, s]) => <div className="times" key={g}><h4>{g}</h4><div>{s.map((iso) => <button type="button" key={iso} aria-pressed={iso === value} onClick={() => onChange(iso)}>{fmtTime(iso)}</button>)}</div></div>)}
    </div>
  );
}
