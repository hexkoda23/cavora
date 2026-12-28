"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, message } from "@/lib/client";
import { fmtLong, fmtTime } from "@/lib/time";
import { SlotPicker } from "./SlotPicker";

/** Counts down to a moment. Empty on the server, so the clock never mismatches. */
export function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t); }, []);
  if (now === null) return <span>&nbsp;</span>;
  const m = Math.round((+new Date(to) - now) / 6e4);
  if (m <= 0) return <span>{m > -15 ? "Now" : "Started"}</span>;
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), r = m % 60;
  return <span>{d ? `${d} ${d === 1 ? "day" : "days"} ${h} hr` : h ? `${h} hr ${r} min` : `${r} min`}</span>;
}
export function ManageBooking({ id, horizon }: { id: string; horizon: number }) {
  const router = useRouter(), [view, setView] = useState<"" | "move" | "cancel">(""), [slot, setSlot] = useState<string | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [stale, setStale] = useState(0);
  const send = async (data: object) => {
    setErr(""); setBusy(true);
    try { await api(`bookings/${id}`, data, "PATCH"); setView(""); setSlot(null); router.refresh(); } catch (e) { setErr(message(e)); setSlot(null); setStale(stale + 1); }
    setBusy(false);
  };
  return (
    <div className="manage">
      <div className="row"><button className="link" onClick={() => setView(view === "move" ? "" : "move")} aria-expanded={view === "move"}>Move</button><button className="link" onClick={() => setView(view === "cancel" ? "" : "cancel")} aria-expanded={view === "cancel"}>Cancel visit</button></div>
      {view === "move" && <><SlotPicker value={slot} onChange={(v) => setSlot(v)} horizon={horizon} except={id} stale={stale} />{slot && <button className="btn" disabled={busy} onClick={() => send({ action: "move", start: slot })}>Move to {fmtLong(slot)}, {fmtTime(slot)}</button>}</>}
      {view === "cancel" && <div className="row"><p>Cancel this visit? The time goes back to other clients.</p><button className="btn" disabled={busy} onClick={() => send({ action: "cancel" })}>Yes, cancel it</button><button className="btn ghost" onClick={() => setView("")}>Keep it</button></div>}
      {err && <p className="error" role="alert">{err}</p>}
    </div>
  );
}
export function ReviewForm({ bookingId }: { bookingId: string }) {
  const router = useRouter(), [open, setOpen] = useState(false), [n, setN] = useState(5), [err, setErr] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try { await api("reviews", { bookingId, rating: n, body: new FormData(e.currentTarget).get("body") }); router.refresh(); } catch (x) { setErr(message(x)); }
  };
  if (!open) return <button className="link" onClick={() => setOpen(true)}>Leave a review</button>;
  return (
    <form className="form" onSubmit={submit}>
      <div className="stars" role="group" aria-label="Rating">{[1, 2, 3, 4, 5].map((i) => <button type="button" key={i} aria-pressed={i === n} aria-label={`${i} out of 5`} className={i <= n ? "on" : ""} onClick={() => setN(i)}>★</button>)}</div>
      <label>How was it?<textarea name="body" rows={3} maxLength={600} required minLength={5} /></label>
      {err && <p className="error" role="alert">{err}</p>}<button className="btn">Send review</button>
    </form>
  );
}
export function Profile({ user }: { user: { name: string; phone: string; care_notes: string; email_reminders: boolean } }) {
  const router = useRouter(), [msg, setMsg] = useState<[string, boolean] | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try { await api("me", { name: f.get("name"), phone: f.get("phone"), care_notes: f.get("care_notes"), email_reminders: f.get("email_reminders") === "on" }, "PATCH"); setMsg(["Saved", true]); router.refresh(); } catch (x) { setMsg([message(x), false]); }
  };
  return (
    <form className="form" onSubmit={submit} onChange={() => setMsg(null)}>
      <label>Name<input name="name" defaultValue={user.name} required /></label>
      <label>Phone or WhatsApp<input name="phone" type="tel" defaultValue={user.phone} required /></label>
      <label>Care notes <small>Allergies or sensitivities your artist should always see.</small><textarea name="care_notes" rows={3} maxLength={500} defaultValue={user.care_notes} /></label>
      <label className="check"><input type="checkbox" name="email_reminders" defaultChecked={user.email_reminders} />Email me reminders</label>
      {msg && <p className={msg[1] ? "good" : "error"} role="status">{msg[0]}</p>}<button className="btn">Save</button>
    </form>
  );
}
