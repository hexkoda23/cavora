"use client";
import Link from "next/link";
import { useState } from "react";
import { DEFAULT_DESIGN } from "@/lib/lash";
import { addDays, at, dayKey, fmtLong } from "@/lib/time";
import { Eye } from "./Eye";
import { Words } from "./Words";

export function InfillClock({ refillDays, text }: { refillDays: number; text: { title: string; text: string } }) {
  const [day, setDay] = useState(0), [date, setDate] = useState("");
  const left = Math.max(0.3, 1 - day * 0.0185), today = dayKey(Date.now());
  const line = day < 3 ? "Fresh. Keep them dry for the first day or two, then clean them daily."
    : day < refillDays - 4 ? "Settled in. A few have shed with your own lashes, which is normal."
    : day <= refillDays + 6 ? "This is the moment for an infill. Enough is left to build on."
    : day < 29 ? "Getting thin. Book soon, or an infill turns into a new set."
    : "More than half are gone. A fresh set will look better than an infill.";
  const pickDate = (v: string) => { setDate(v); if (v && v <= today) setDay(Math.min(35, Math.round((+at(today, "12:00") - +at(v, "12:00")) / 864e5))); };
  return (
    <section id="infill" className="clock lid" data-scrub="enter">
      <div className="wrap">
        <div className="head"><h2><Words>{text.title}</Words></h2><p>{text.text}</p></div>
        <Eye theme="night" retention={left} design={{ ...DEFAULT_DESIGN, style: "volume", length: 13 }} label={`A lash set on day ${day}, about ${Math.round(left * 100)} percent left`} />
        <div className="dial">
          <p className="count" aria-live="polite"><b>Day {day}</b><span>about {Math.round(left * 20) * 5}% left</span></p>
          <input id="infill-day" aria-label="Days since your set" type="range" min={0} max={35} value={day} onChange={(e) => { setDay(+e.target.value); setDate(""); }} style={{ "--at": `${(day / 35) * 100}%` } as React.CSSProperties} />
          <p className="line">{line}</p>
          <div className="when">
            <label htmlFor="last-set">Date of your last set</label>
            <input id="last-set" type="date" max={today} value={date} onChange={(e) => pickDate(e.target.value)} />
            {date && date <= today && <p>{addDays(date, refillDays) >= today ? `Your infill is best around ${fmtLong(at(addDays(date, refillDays), "12:00"))}.` : day >= 29 ? "It is time for a new set." : "Your infill is due now."}</p>}
            <Link className="btn light" href={`/book?service=${day >= 29 ? "hybrid" : "infill"}`}>{day >= 29 ? "Book a new set" : "Book an infill"}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
