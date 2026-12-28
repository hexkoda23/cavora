import "server-only";
import { q, id } from "./db";
import { cancelPath, getSettings, type Booking } from "./booking";
import type { Settings } from "./catalog";
import { TZ, at, dayKey, fmtDay, fmtLong, fmtTime, naira, relativeDay } from "./time";
import { sendEmail, type Extras } from "./email";

type Note = { userId: string; kind: string; title: string; body: string; bookingId?: string; dedupe: string; path?: string; email?: boolean;
  /** Clients can switch reminders off. News about a booking always goes out. */
  reminder?: boolean; button?: string; mail?: Extras };
/** Saves a notification once. A repeat with the same dedupe key does nothing. */
export async function notify(n: Note) {
  const [row] = await q<{ id: string }>(
    "insert into notifications (id,user_id,kind,title,body,booking_id,dedupe) values ($1,$2,$3,$4,$5,$6,$7) on conflict (dedupe) do nothing returning id",
    [id(), n.userId, n.kind, n.title, n.body, n.bookingId ?? null, n.dedupe]);
  if (!row) return false;
  if (n.email !== false) {
    const [u] = await q<{ email: string; email_reminders: boolean }>("select email,email_reminders from users where id=$1", [n.userId]);
    const status = u.email_reminders || !n.reminder ? await sendEmail(u.email, n.title, n.body, n.path, n.button, n.mail) : "off";
    await q("update notifications set email_status=$2 where id=$1", [row.id, status]);
  }
  return true;
}
async function notifyStudio(n: Omit<Note, "userId" | "path">) {
  for (const s of await q<{ id: string }>("select id from users where role='studio'"))
    await notify({ ...n, userId: s.id, dedupe: `${n.dedupe}:${s.id}`, path: "/admin" });
}
const who = async (b: Booking) => (await q<{ name: string; phone: string; email: string }>("select name,phone,email from users where id=$1", [b.user_id]))[0];
const daysLeft = (b: Booking) => Math.round((+at(dayKey(b.starts_at), "12:00") - +at(dayKey(Date.now()), "12:00")) / 864e5);
const toGo = (n: number) => (n <= 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days to go`);

/** The visit written out, the days left, and a cancel link while cancelling is still allowed. */
async function visitMail(b: Booking, set: Settings, reminder = false): Promise<Extras> {
  const open = +b.starts_at - Date.now() > set.changeHours * 36e5;
  return {
    big: toGo(daysLeft(b)),
    rows: [["Service", b.service_name], ["Day", fmtLong(b.starts_at)], ["Time", fmtTime(b.starts_at)], ["Pay at the studio", naira(b.total)], ...(set.address ? [["Address", set.address] as [string, string]] : []), ["Reference", b.ref]],
    link: open ? { path: await cancelPath(b), label: "Cancel this appointment", note: `You can cancel until ${set.changeHours} hours before your visit. No need to sign in.` } : undefined,
    foot: reminder ? "You can turn reminder emails off in your Cavora account." : undefined,
  };
}

export async function onBooked(b: Booking) {
  const [u, set] = await Promise.all([who(b), getSettings()]), when = `${fmtLong(b.starts_at)} at ${fmtTime(b.starts_at)}`, mail = await visitMail(b, set);
  await Promise.all([
    notify({ userId: b.user_id, button: "See my appointment", mail, kind: "booked", bookingId: b.id, dedupe: `booked:${b.id}`, title: "Your appointment is booked", body: `${b.service_name}, ${when}. ${b.discount ? `Your first visit offer took ${naira(b.discount)} off, so you pay` : "You pay"} ${naira(b.total)} at the studio. Reference ${b.ref}.` }),
    notifyStudio({ kind: "studio_booked", bookingId: b.id, dedupe: `studio_booked:${b.id}`, title: `New booking: ${u.name}`, body: `${b.service_name}, ${when}. ${u.phone}`, button: "Open the diary", mail: { rows: [["Client", u.name], ["Phone", u.phone], ["Email", u.email], ...mail.rows!, ...(b.note ? [["Note", b.note] as [string, string]] : [])] } }),
  ]);
}
export async function onChanged(b: Booking, what: "moved" | "cancelled", byStudio: boolean) {
  const [u, set] = await Promise.all([who(b), getSettings()]), when = `${fmtLong(b.starts_at)} at ${fmtTime(b.starts_at)}`, key = `${what}:${b.id}:${+b.starts_at}`;
  await Promise.all([
    notify({ userId: b.user_id, ...(what === "moved" ? { button: "See my appointment", mail: await visitMail(b, set) } : { path: "/book", button: "Book another time" }), kind: what, bookingId: b.id, dedupe: `${key}:${Date.now()}`, title: what === "moved" ? "Your appointment has moved" : "Your appointment is cancelled", body: what === "moved" ? `${b.service_name}: now ${when}.` : `Your visit on ${when} has been cancelled${byStudio ? " by the studio" : ""}: ${b.service_name}.` }),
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
    const mail = await visitMail(b, set, true);
    // Not straight after booking: they have only just had the confirmation.
    if (left > 3 && Date.now() - +b.created_at > 3 * 36e5)
      await count(notify({ userId: b.user_id, reminder: true, mail, kind: "day_before", bookingId: b.id, dedupe: `day:${b.id}:${stamp}`, title: `See you ${relativeDay(b.starts_at)} at ${time}`, body: `${b.service_name}. Come with clean, bare lashes and no mascara, and skip caffeine for an hour or two before so your eyes stay still.` }));
    if (left <= 3)
      await count(notify({ userId: b.user_id, reminder: true, mail, kind: "soon", bookingId: b.id, dedupe: `soon:${b.id}:${stamp}`, title: `Your visit is today at ${time}`, body: `${b.service_name} at Cavora. ${set.address ? `We are at ${set.address}.` : "We are ready for you."}` }));
    if (left <= 0.5) {
      const u = await who(b);
      const [s] = await q<{ id: string }>("select id from users where role='studio' limit 1");
      if (s) await count(notify({ userId: s.id, kind: "studio_next", bookingId: b.id, dedupe: `next:${b.id}:${stamp}`, title: `${u.name} arrives at ${time}`, body: `${b.service_name}. ${u.phone}`, path: "/admin", email: false }));
    }
  }
  // Countdown: every second day until the visit, by day and never within 20 hours of other news about it.
  const hour = Number(fmtTime(new Date()).slice(0, 2));
  if (hour >= 7 && hour < 21) {
    const counting = await q<Booking & { days: number }>(
      `select * from (select b.*, (b.starts_at at time zone '${TZ}')::date - (now() at time zone '${TZ}')::date as days from bookings b where b.status='booked' and b.starts_at > now()) b
       where days >= 2 and days % 2 = 0 and not exists (select 1 from notifications n where n.booking_id=b.id and n.user_id=b.user_id and n.created_at > now() - interval '20 hours') order by starts_at`);
    for (const b of counting) {
      const dedupe = `count:${b.id}:${+b.starts_at}:${b.days}`;
      const fresh = await notify({ userId: b.user_id, reminder: true, button: "See my appointment", mail: await visitMail(b, set, true), kind: "countdown", bookingId: b.id, dedupe, title: `${b.days} days until your lashes`, body: `${b.service_name}, ${fmtLong(b.starts_at)} at ${fmtTime(b.starts_at)}. We are looking forward to seeing you.` });
      // The bell keeps only the latest count.
      if (fresh) { sent++; await q("delete from notifications where booking_id=$1 and kind='countdown' and dedupe<>$2", [b.id, dedupe]); }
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
      await count(notify({ userId: d.user_id, reminder: true, button: "Book an infill", kind: "infill", bookingId: d.id, dedupe: `infill:${d.id}`, title: "Your lashes are ready for an infill", body: `Your last set was on ${fmtDay(d.ends_at)}. An infill now keeps it full without starting over.`, path: "/book?service=infill" }));
  }
  return sent;
}
