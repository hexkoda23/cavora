import "server-only";
import { q, id } from "./db";
import { getSettings, type Booking } from "./booking";
import { fmtDay, fmtLong, fmtTime, naira, relativeDay } from "./time";
import { siteUrl } from "./site";

type Note = { userId: string; kind: string; title: string; body: string; bookingId?: string; dedupe: string; path?: string; email?: boolean };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const emailReady = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

export async function sendEmail(to: string, subject: string, text: string, path = "/account", button = "Open Cavora") {
  if (!emailReady()) return "not_connected";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM, to, subject, text: `${text}\n\n${siteUrl()}${path}`,
        html: `<div style="background:#f9ccd4;padding:40px 16px;font-family:Poppins,Helvetica,Arial,sans-serif;color:#281317"><div style="max-width:480px;margin:auto;background:#fff5f6;border-radius:24px;padding:36px"><div style="font-size:22px;letter-spacing:.12em;color:#b26476">CAVORA</div><h1 style="font-size:24px;line-height:1.2;margin:24px 0 12px">${esc(subject)}</h1><p style="font-size:16px;line-height:1.6;margin:0 0 28px">${esc(text)}</p><a href="${siteUrl()}${path}" style="background:#281317;color:#f9ccd4;text-decoration:none;padding:14px 24px;border-radius:99px;display:inline-block">${esc(button)}</a></div></div>`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error("Email was not accepted:", r.status, await r.text());
    return r.ok ? "sent" : "failed";
  } catch (e) {
    console.error("Email failed:", e);
    return "failed";
  }
}
/** Saves a notification once. A repeat with the same dedupe key does nothing. */
export async function notify(n: Note) {
  const [row] = await q<{ id: string }>(
    "insert into notifications (id,user_id,kind,title,body,booking_id,dedupe) values ($1,$2,$3,$4,$5,$6,$7) on conflict (dedupe) do nothing returning id",
    [id(), n.userId, n.kind, n.title, n.body, n.bookingId ?? null, n.dedupe]);
  if (!row) return false;
  if (n.email !== false) {
    const [u] = await q<{ email: string; email_reminders: boolean }>("select email,email_reminders from users where id=$1", [n.userId]);
    const status = u.email_reminders ? await sendEmail(u.email, n.title, n.body, n.path) : "off";
    await q("update notifications set email_status=$2 where id=$1", [row.id, status]);
  }
  return true;
}
async function notifyStudio(n: Omit<Note, "userId" | "path">) {
  for (const s of await q<{ id: string }>("select id from users where role='studio'"))
    await notify({ ...n, userId: s.id, dedupe: `${n.dedupe}:${s.id}`, path: "/admin" });
}
const who = async (b: Booking) => (await q<{ name: string; phone: string }>("select name,phone from users where id=$1", [b.user_id]))[0];

export async function onBooked(b: Booking) {
  const u = await who(b), when = `${fmtLong(b.starts_at)} at ${fmtTime(b.starts_at)}`;
  await Promise.all([
    notify({ userId: b.user_id, kind: "booked", bookingId: b.id, dedupe: `booked:${b.id}`, title: "Your appointment is booked", body: `${b.service_name}, ${when}. ${b.discount ? `Your first visit offer took ${naira(b.discount)} off, so you pay` : "You pay"} ${naira(b.total)} at the studio. Reference ${b.ref}.` }),
    notifyStudio({ kind: "studio_booked", bookingId: b.id, dedupe: `studio_booked:${b.id}`, title: `New booking: ${u.name}`, body: `${b.service_name}, ${when}. ${u.phone}` }),
  ]);
}
export async function onChanged(b: Booking, what: "moved" | "cancelled", byStudio: boolean) {
  const u = await who(b), when = `${fmtLong(b.starts_at)} at ${fmtTime(b.starts_at)}`, key = `${what}:${b.id}:${+b.starts_at}`;
  await Promise.all([
    notify({ userId: b.user_id, kind: what, bookingId: b.id, dedupe: `${key}:${Date.now()}`, title: what === "moved" ? "Your appointment has moved" : "Your appointment is cancelled", body: what === "moved" ? `${b.service_name}: now ${when}.` : `Your visit on ${when} has been cancelled${byStudio ? " by the studio" : ""}: ${b.service_name}.` }),
    byStudio ? null : notifyStudio({ kind: `studio_${what}`, bookingId: b.id, dedupe: `studio_${key}:${Date.now()}`, title: `${u.name} ${what === "moved" ? "moved a visit" : "cancelled"}`, body: `${b.service_name}, ${what === "moved" ? "now " : ""}${when}.` }),
  ]);
}

/**
 * Sends every reminder that is due. Safe to run as often as you like: each
 * reminder has one key per appointment time, so it can only go out once.
 */
export async function runReminders() {
  const set = await getSettings();
  let sent = 0;
  const count = async (p: Promise<unknown>) => { if (await p) sent++; };
  // 36 hours, so one run each morning reaches every client booked for the next day.
  const soon = await q<Booking>("select * from bookings where status='booked' and starts_at > now() and starts_at < now() + interval '36 hours' order by starts_at");
  for (const b of soon) {
    const left = (+b.starts_at - Date.now()) / 36e5, stamp = +b.starts_at, time = fmtTime(b.starts_at);
    // Not straight after booking: they have only just had the confirmation.
    if (left > 3 && Date.now() - +b.created_at > 3 * 36e5)
      await count(notify({ userId: b.user_id, kind: "day_before", bookingId: b.id, dedupe: `day:${b.id}:${stamp}`, title: `See you ${relativeDay(b.starts_at)} at ${time}`, body: `${b.service_name}. Come with clean, bare lashes and no mascara, and skip caffeine for an hour or two before so your eyes stay still.` }));
    if (left <= 3)
      await count(notify({ userId: b.user_id, kind: "soon", bookingId: b.id, dedupe: `soon:${b.id}:${stamp}`, title: `Your visit is today at ${time}`, body: `${b.service_name} at Cavora. ${set.address ? `We are at ${set.address}.` : "We are ready for you."}` }));
    if (left <= 0.5) {
      const u = await who(b);
      const [s] = await q<{ id: string }>("select id from users where role='studio' limit 1");
      if (s) await count(notify({ userId: s.id, kind: "studio_next", bookingId: b.id, dedupe: `next:${b.id}:${stamp}`, title: `${u.name} arrives at ${time}`, body: `${b.service_name}. ${u.phone}`, path: "/admin", email: false }));
    }
  }
  // Infill nudge: the latest finished lash set is old enough and nothing is booked.
  const due = await q<{ user_id: string; id: string; ends_at: Date }>(
    `select distinct on (b.user_id) b.user_id, b.id, b.ends_at from bookings b join services s on s.id=b.service_id
     where b.status='completed' and s.refill and not exists (select 1 from bookings n where n.user_id=b.user_id and n.status='booked')
     order by b.user_id, b.ends_at desc`);
  for (const d of due) {
    const age = (Date.now() - +d.ends_at) / 864e5;
    if (age >= set.refillDays - 3 && age < set.refillDays + 14)
      await count(notify({ userId: d.user_id, kind: "infill", bookingId: d.id, dedupe: `infill:${d.id}`, title: "Your lashes are ready for an infill", body: `Your last set was on ${fmtDay(d.ends_at)}. An infill now keeps it full without starting over.`, path: "/book?service=infill" }));
  }
  return sent;
}
