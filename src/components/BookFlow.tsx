"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, loadDesign, message, saveDesign } from "@/lib/client";
import { MAX_SERVICES, clash, type Service } from "@/lib/catalog";
import { DEFAULT_DESIGN, MAPS, STYLES, describe, type Design } from "@/lib/lash";
import { duration, fmtLong, fmtTime, naira } from "@/lib/time";
import { Fields } from "./AuthForm";
import { DesignControls } from "./Designer";
import { Eye } from "./Eye";
import { SlotPicker } from "./SlotPicker";

type Props = { services: Service[]; first: string[]; user: { name: string; design: Design | null } | null; isNew: boolean; percent: number; horizon: number };

/** Adds a service. A second lash set takes the place of the first. */
function add(services: Service[], ids: string[], id: string) {
  const s = services.find((x) => x.id === id); if (!s || ids.includes(id)) return ids;
  const kept = ids.filter((x) => !clash(services.find((y) => y.id === x)!, s));
  return kept.length < MAX_SERVICES ? [...kept, id] : ids;
}

export function BookFlow({ services, first, user, isNew, percent, horizon }: Props) {
  const router = useRouter();
  const [ids, setIds] = useState(() => first.reduce<string[]>((a, id) => add(services, a, id), [])), [slot, setSlot] = useState<string | null>(null), [design, setDesign] = useState<Design>(user?.design ?? DEFAULT_DESIGN);
  const [tune, setTune] = useState(false), [mode, setMode] = useState<"signup" | "login">("signup"), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [stale, setStale] = useState(0), [short, setShort] = useState(false);
  // Signing in can happen inside this form, so remember it even if the booking itself then fails.
  const [me, setMe] = useState({ in: !!user, isNew });
  const chosen = services.filter((s) => ids.includes(s.id)), any = chosen.length > 0, price = chosen.reduce((n, s) => n + s.price, 0), minutes = chosen.reduce((n, s) => n + s.minutes, 0);
  const set = chosen.find((s) => s.style), infill = set?.id === "infill";
  const worn: Design | null = set?.style ? { ...design, style: infill ? design.style : set.style } : null;
  useEffect(() => { const s = loadDesign(); if (s && STYLES[s.style as Design["style"]] && MAPS[s.map as Design["map"]]) setDesign(s); }, []);
  const off = me.isNew ? Math.round((price * percent) / 100) : 0;
  const toggle = (id: string) => { const next = ids.includes(id) ? ids.filter((x) => x !== id) : add(services, ids, id); setIds(next); if (!next.length) { setSlot(null); setShort(false); } setErr(""); };
  const retime = (v: string | null, tooShort = false) => { setShort(tooShort); setErr(""); setSlot(v); };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!any || !slot) return;
    const { note, ...account } = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setErr(""); setBusy(true);
    try {
      if (!me.in) {
        await api(`auth/${mode}`, account);
        const r = await api<{ isNew: boolean }>("me");
        const lost = me.isNew && !r.isNew && percent > 0;
        setMe({ in: true, isNew: r.isNew });
        if (lost) { setErr("Welcome back. The first visit offer has already been used, so the total has changed. Check it, then confirm."); setBusy(false); router.refresh(); return; }
      }
      const r = await api<{ id: string }>("bookings", { serviceIds: ids, start: slot, design: worn, note: note ?? "" });
      router.push(`/booked/${r.id}`); router.refresh();
    } catch (x) {
      setErr(message(x)); setBusy(false);
      if ((x as { status?: number }).status === 409 && /time/.test(message(x))) { setSlot(null); setStale(stale + 1); }
    }
  };
  const cats = (["lashes", "brows", "makeup"] as const).filter((c) => services.some((s) => s.category === c));
  return (
    <form className="book wrap" onSubmit={submit}>
      <div className="steps">
        <h1>Book your visit</h1>
        <section aria-labelledby="s1"><h2 id="s1">What would you like?</h2><p className="hint">Pick as many as you like and we will do them in one visit. One lash set at a time.</p>
          {cats.map((c) => <div key={c} className="choices" role="group" aria-label={c}>{services.filter((s) => s.category === c).map((s) => (
            <button type="button" key={s.id} aria-pressed={ids.includes(s.id)} onClick={() => toggle(s.id)}><i aria-hidden="true" /><b>{s.name}</b><span>{duration(s.minutes)}</span><span>{naira(s.price)}</span></button>))}</div>)}
          {any && <div className="picked"><p aria-live="polite"><b>{chosen.length === 1 ? chosen[0].name : `${chosen.length} services`}</b><span>{duration(minutes)}, {naira(price)}</span></p><button type="button" className="btn small light" onClick={() => document.getElementById("when")?.scrollIntoView({ behavior: "smooth", block: "start" })}>{slot ? "See times" : "Choose a time"}</button></div>}
        </section>
        {any && <section id="when" aria-labelledby="s2"><h2 id="s2">When suits you?</h2>{short && <p className="error" role="alert">Your last time is not long enough for everything you picked. Please choose another.</p>}<SlotPicker services={ids} minutes={minutes} value={slot} onChange={retime} horizon={horizon} stale={stale} /></section>}
        {any && slot && (
          <section aria-labelledby="s3">
            <h2 id="s3">{me.in ? "Anything we should know?" : mode === "signup" ? "Who is coming?" : "Welcome back"}</h2>
            <div className="form">
              {!me.in && <><div className="tabs" role="group" aria-label="Account"><button type="button" aria-pressed={mode === "signup"} onClick={() => setMode("signup")}>I'm new</button><button type="button" aria-pressed={mode === "login"} onClick={() => setMode("login")}>I have an account</button></div><Fields key={mode} mode={mode} /></>}
              <label>Note for your artist <small>Allergies, sensitive eyes, or how you want to look. Optional.</small><textarea name="note" rows={3} maxLength={500} /></label>
            </div>
          </section>
        )}
      </div>
      <aside className={`summary ${chosen.length > 1 ? "many" : ""}`} aria-label="Your booking">
        <div className={`fit ${worn && tune ? "tuning" : ""}`}>
          <div className="look">{worn ? <Eye theme="night" design={worn} label={`Your design: ${describe(worn)}`} /> : <Eye theme="night" bare open={any} label="An eye with natural lashes" />}</div>
          {worn && <><p className="spec">{describe(worn)}</p><button type="button" className="link" onClick={() => setTune(!tune)} aria-expanded={tune}>{tune ? "Done" : "Adjust the design"}</button>{tune && <DesignControls value={worn} lockStyle={!infill} onChange={(d) => { setDesign(d); saveDesign(d); }} />}</>}
        </div>
        <dl>
          {!any && <div><dt>Choose one or more services</dt><dd /></div>}
          {chosen.map((s) => <div key={s.id}><dt>{s.name}<button type="button" className="link" onClick={() => toggle(s.id)} aria-label={`Remove ${s.name}`}>Remove</button></dt><dd>{naira(s.price)}</dd></div>)}
          {off > 0 && <div className="off"><dt>First visit, {percent}% off</dt><dd>−{naira(off)}</dd></div>}
          {any && <div><dt>{slot ? fmtLong(slot) : "Time in the chair"}</dt><dd>{slot ? `${fmtTime(slot)} to ${fmtTime(new Date(+new Date(slot) + minutes * 6e4))}` : duration(minutes)}</dd></div>}
          {any && <div className="sum"><dt>Pay at the studio</dt><dd>{naira(price - off)}</dd></div>}
        </dl>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn light" disabled={!any || !slot || busy}>{busy ? "Booking" : !any ? "Choose a service" : !slot ? "Choose a time" : me.in ? "Confirm booking" : mode === "signup" ? "Create account and book" : "Sign in and book"}</button>
        <p className="fine">{me.in ? "Nothing to pay now." : <>Nothing to pay now. See our <Link href="/privacy">privacy note</Link>.</>}</p>
      </aside>
    </form>
  );
}
