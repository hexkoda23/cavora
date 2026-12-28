"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Day } from "@/lib/booking";
import type { Service } from "@/lib/catalog";
import { api, message } from "@/lib/client";
import { DAY_LABEL, DAY_SHORT, dayState } from "@/lib/days";
import { addDays, at, dayKey, fmtLong, weekday } from "@/lib/time";
import { Words } from "./Words";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const shift = (m: string, n: number) => { const [y, k] = m.split("-").map(Number); return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 7); };
const length = (m: string) => { const [y, k] = m.split("-").map(Number); return new Date(Date.UTC(y, k, 0)).getUTCDate(); };

/** A month anyone can read without signing in. It follows the diary, so bookings, blocks and hours show by themselves. */
export function FreeDays({ services, horizon, text }: { services: Service[]; horizon: number; text: { title: string; text: string } }) {
  const [today, setToday] = useState(""), [m, setM] = useState(""), [svc, setSvc] = useState(services[0]?.id ?? ""), [days, setDays] = useState<{ key: string; list: Day[] } | null>(null), [err, setErr] = useState(""), [near, setNear] = useState(false), [tick, setTick] = useState(0);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const t = dayKey(Date.now()); setToday(t); setM(t.slice(0, 7));
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "500px" }); io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  // While it is on screen it checks the diary again every minute, and when the visitor comes back to the tab.
  useEffect(() => {
    if (!near) return;
    const again = () => { if (!document.hidden) { setToday(dayKey(Date.now())); setTick((n) => n + 1); } }, t = setInterval(again, 60_000);
    document.addEventListener("visibilitychange", again);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", again); };
  }, [near]);
  const first = `${m}-01`, size = m ? length(m) : 0, from = first < today ? today : first, key = `${m}:${svc}`;
  useEffect(() => {
    if (!near || !m || !svc) return;
    let live = true;
    const count = size - Number(from.slice(8)) + 1;
    api<{ days: Day[] }>(`availability?services=${encodeURIComponent(svc)}&from=${from}&days=${count}`)
      .then((r) => { if (live) { setErr(""); setDays({ key, list: r.days }); } }).catch((e) => live && setErr(message(e)));
    return () => { live = false; };
  }, [near, m, svc, from, size, key, tick]);
  const last = today && addDays(today, horizon), ready = days?.key === key, lead = m ? (weekday(first) + 6) % 7 : 0;
  const free = ready ? days.list.filter((d) => ["free", "few"].includes(dayState(d, last))) : [];
  return (
    <section id="days" className="freedays lid" data-scrub="enter" ref={box}>
      <div className="wrap">
        <div>
          <h2><Words>{text.title}</Words></h2><p>{text.text}</p>
          <label>Show days for<select value={svc} onChange={(e) => setSvc(e.target.value)}>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <p className="sum" aria-live="polite">{err || !ready ? "" : free.length ? `${free.length} free ${free.length === 1 ? "day" : "days"} left in ${month.format(new Date(`${first}T12:00:00Z`)).split(" ")[0]}. The next is ${fmtLong(at(free[0].date, "12:00"))}.` : "Nothing free this month. Try the next one."}</p>
        </div>
        <div className="month">
          <div className="weeks"><button type="button" className="round" disabled={!m || m <= today.slice(0, 7)} onClick={() => setM(shift(m, -1))} aria-label="Previous month">←</button><b>{m ? month.format(new Date(`${first}T12:00:00Z`)) : "\u00a0"}</b><button type="button" className="round" disabled={!m || `${shift(m, 1)}-01` > last} onClick={() => setM(shift(m, 1))} aria-label="Next month">→</button></div>
          {err ? <p className="error" role="alert">{err} <button type="button" className="link" onClick={() => setTick(tick + 1)}>Try again</button></p> : (
            <div className="cells" aria-busy={!ready}>
              {WEEK.map((w) => <span key={w} className="wd" aria-hidden="true">{w}</span>)}
              {Array.from({ length: lead }, (_, i) => <i key={`l${i}`} />)}
              {Array.from({ length: size }, (_, i) => {
                const date = `${m}-${String(i + 1).padStart(2, "0")}`, d = ready ? days.list.find((x) => x.date === date) : undefined;
                if (!d) return <span key={date} className={date < today ? "day later" : "day wait"}><b>{i + 1}</b><small>&nbsp;</small></span>;
                const s = dayState(d, last), name = `${fmtLong(at(date, "12:00"))}, ${DAY_LABEL[s].toLowerCase()}`, inside = <><b aria-hidden="true">{i + 1}</b><small aria-hidden="true">{DAY_SHORT[s] || "\u00a0"}</small></>;
                return s === "free" || s === "few"
                  ? <Link key={date} className={`day ${s}`} href={`/book?service=${svc}&day=${date}`} aria-label={`${name}. Book this day`} prefetch={false}>{inside}</Link>
                  : <span key={date} className={`day ${s}`} role="img" aria-label={name}>{inside}</span>;
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
