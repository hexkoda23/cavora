"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Service, Settings } from "@/lib/catalog";
import { api, message } from "@/lib/client";
import { fmtTime } from "@/lib/time";
import { Countdown } from "./AccountParts";

type Next = { id: string; name: string; phone: string; service_name: string; starts_at: string; ends_at: string };

function chime() {
  try {
    const a = new AudioContext();
    [659, 880, 1108].forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.16;
      o.frequency.value = f; o.connect(g).connect(a.destination);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.14, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      o.start(t); o.stop(t + 1);
    });
  } catch {}
}
/** The next client, always on screen. Rings 30 and 10 minutes before they arrive. */
export function NextClient() {
  const router = useRouter(), [next, setNext] = useState<Next | null | undefined>(undefined), [alerts, setAlerts] = useState(false), version = useRef(""), rung = useRef(new Set<string>());
  const pull = useCallback(async () => {
    try {
      const r = await api<{ next: Next | null; version: string }>("studio/pulse");
      setNext(r.next);
      if (version.current && version.current !== r.version) router.refresh();
      version.current = r.version;
    } catch {}
  }, [router]);
  useEffect(() => { setAlerts(typeof Notification !== "undefined" && Notification.permission === "granted"); pull(); const t = setInterval(pull, 30_000); return () => clearInterval(t); }, [pull]);
  useEffect(() => {
    if (!next) return;
    const check = () => {
      const m = (+new Date(next.starts_at) - Date.now()) / 6e4;
      for (const mark of [10, 30]) {
        const key = `${next.id}:${next.starts_at}:${mark}`;
        if (m > 0 && m <= mark && !rung.current.has(key)) {
          rung.current.add(key); if (mark === 10) rung.current.add(`${next.id}:${next.starts_at}:30`);
          chime();
          if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification(`${next.name} arrives in ${Math.ceil(m)} minutes`, { body: `${next.service_name} at ${fmtTime(next.starts_at)}`, tag: key });
          break;
        }
      }
    };
    check(); const t = setInterval(check, 15_000); return () => clearInterval(t);
  }, [next]);
  return (
    <div className="upnext">
      {next === undefined ? <p>Checking the diary</p> : next ? (
        <><div><h2>Next in the chair</h2><p className="big">{next.name}</p><p>{next.service_name}, {fmtTime(next.starts_at)} to {fmtTime(next.ends_at)}</p></div>
          <p className="big"><Countdown to={next.starts_at} /></p>
          <div className="row"><a className="btn light" href={`tel:${next.phone}`}>Call</a></div></>
      ) : <div><h2>Next in the chair</h2><p className="big">Nobody booked yet</p></div>}
      {!alerts && <button className="link" onClick={async () => { if (typeof Notification === "undefined") return; setAlerts((await Notification.requestPermission()) === "granted"); chime(); }}>Alert me on this device before each client</button>}
    </div>
  );
}
export function Mark({ id, status }: { id: string; status: string }) {
  const router = useRouter(), [err, setErr] = useState("");
  const set = (s: string) => api("studio/status", { id, status: s }).then(() => router.refresh()).catch((e) => setErr(message(e)));
  const drop = () => { if (confirm("Cancel this visit and tell the client?")) api(`bookings/${id}`, { action: "cancel" }, "PATCH").then(() => router.refresh()).catch((e) => setErr(message(e))); };
  return <div className="row mark">{status === "booked" ? <><button onClick={() => set("completed")}>Done</button><button onClick={() => set("no_show")}>No show</button><button onClick={drop}>Cancel</button></> : <button onClick={() => set("booked")}>Undo</button>}{err && <p className="error" role="alert">{err}</p>}</div>;
}
function useSave() {
  const router = useRouter(), [msg, setMsg] = useState<[string, boolean] | null>(null);
  const save = async (path: string, data: unknown, ok = "Saved") => { try { const r = await api<{ clash?: number }>(path, data); setMsg([r.clash ? `Saved. ${r.clash} client${r.clash > 1 ? "s are" : " is"} already booked in that time, so contact them.` : ok, true]); router.refresh(); return true; } catch (e) { setMsg([message(e), false]); return false; } };
  return { save, clear: () => setMsg(null), note: msg && <p className={msg[1] ? "good" : "error"} role="status">{msg[0]}</p> };
}
export function BlockForm({ date }: { date: string }) {
  const { save, note } = useSave();
  return (
    <form className="form inline" onSubmit={async (e) => { e.preventDefault(); const el = e.currentTarget; if (await save("studio/block", Object.fromEntries(new FormData(el)), "Time blocked")) el.reset(); }}>
      <label>Date<input type="date" name="date" defaultValue={date} key={date} required /></label><label>From<input type="time" name="from" defaultValue="09:00" required /></label><label>To<input type="time" name="to" defaultValue="18:00" required /></label><label>Reason<input name="reason" maxLength={100} placeholder="Holiday, walk-in, training" /></label><button className="btn">Block time</button>{note}
    </form>
  );
}
export function Unblock({ id }: { id: string }) { const { save, note } = useSave(); return <><button className="link" onClick={() => save("studio/unblock", { id })}>Remove</button>{note}</>; }
export function ServiceForm({ s }: { s: Service }) {
  const { save, note, clear } = useSave();
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); save("studio/service", { id: s.id, name: f.get("name"), blurb: f.get("blurb"), price: Number(f.get("price")), minutes: Number(f.get("minutes")), active: f.get("active") === "on" }); };
  return (
    <form className="form service" onSubmit={submit} onChange={clear}>
      <label>Name<input name="name" defaultValue={s.name} required /></label><label>Price (₦)<input name="price" type="number" min={0} step={100} defaultValue={s.price} required /></label><label>Minutes<input name="minutes" type="number" min={15} step={15} max={480} defaultValue={s.minutes} required /></label>
      <label className="wide">Description<input name="blurb" defaultValue={s.blurb} maxLength={200} /></label><label className="check"><input type="checkbox" name="active" defaultChecked={s.active} />On the menu</label><button className="btn small">Save</button>{note}
    </form>
  );
}
export function NewService() {
  const { save, note } = useSave();
  return (
    <form className="form service" onSubmit={async (e) => { e.preventDefault(); const el = e.currentTarget, f = new FormData(el); if (await save("studio/service-new", { name: f.get("name"), category: f.get("category"), blurb: f.get("blurb"), price: Number(f.get("price")), minutes: Number(f.get("minutes")) }, "Added to the menu")) el.reset(); }}>
      <label>Name<input name="name" required /></label><label>Price (₦)<input name="price" type="number" min={0} step={100} required /></label><label>Minutes<input name="minutes" type="number" min={15} step={15} max={480} defaultValue={60} required /></label>
      <label className="wide">Description<input name="blurb" maxLength={200} /></label><label>Category<select name="category"><option value="lashes">Lashes</option><option value="brows">Brows</option><option value="makeup">Makeup</option></select></label><button className="btn small">Add service</button>{note}
    </form>
  );
}
export function RemoveLead({ id }: { id: string }) { const { save, note } = useSave(); return <><button className="link" onClick={() => save("studio/lead-remove", { id })}>Remove</button>{note}</>; }
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function SettingsForm({ s }: { s: Settings }) {
  const { save, note, clear } = useSave();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? ""), n = (k: string) => Number(f.get(k));
    save("studio/settings", { hours: DAYS.map((_, i) => (f.get(`on${i}`) ? [t(`a${i}`), t(`b${i}`)] : null)), chairs: n("chairs"), bufferMinutes: n("bufferMinutes"), leadHours: n("leadHours"), changeHours: n("changeHours"), refillDays: n("refillDays"), newClientPercent: n("newClientPercent"), phone: t("phone"), whatsapp: t("whatsapp"), instagram: t("instagram"), email: t("email"), address: t("address") });
  };
  const num = (k: keyof Settings, label: string, min: number, max: number) => <label>{label}<input name={k} type="number" min={min} max={max} defaultValue={s[k] as number} required /></label>;
  return (
    <form className="form settings" onSubmit={submit} onChange={clear}>
      <fieldset><legend>Opening hours</legend>{DAYS.map((d, i) => <div className="hours" key={d}><label className="check"><input type="checkbox" name={`on${i}`} defaultChecked={!!s.hours[i]} />{d}</label><input aria-label={`${d} opens`} type="time" name={`a${i}`} defaultValue={s.hours[i]?.[0] ?? "09:00"} /><input aria-label={`${d} closes`} type="time" name={`b${i}`} defaultValue={s.hours[i]?.[1] ?? "18:00"} /></div>)}</fieldset>
      <fieldset><legend>Contact details shown on the site</legend><label>Address<input name="address" defaultValue={s.address} /></label><label>Phone<input name="phone" type="tel" defaultValue={s.phone} /></label><label>WhatsApp<input name="whatsapp" type="tel" defaultValue={s.whatsapp} /></label><label>Instagram<input name="instagram" defaultValue={s.instagram} /></label><label>Email<input name="email" type="email" defaultValue={s.email} /></label></fieldset>
      <fieldset><legend>Booking rules</legend>{num("newClientPercent", "First visit discount (%)", 0, 50)}{num("chairs", "Clients at the same time", 1, 20)}{num("bufferMinutes", "Minutes between clients", 0, 120)}{num("leadHours", "Shortest notice to book (hours)", 0, 168)}{num("changeHours", "Changes close (hours before)", 0, 168)}{num("refillDays", "Infill reminder (days after a set)", 7, 60)}</fieldset>
      <div>{note}<button className="btn">Save changes</button></div>
    </form>
  );
}
export function Publish({ id, on }: { id: string; on: boolean }) { const { save, note } = useSave(); return <><button className="btn small" onClick={() => save("studio/review", { id, published: !on })}>{on ? "Hide" : "Show on site"}</button>{note}</>; }
export function DateJump({ date }: { date: string }) { const router = useRouter(); return <input aria-label="Go to date" type="date" value={date} onChange={(e) => e.target.value && router.push(`/admin?date=${e.target.value}`)} />; }
