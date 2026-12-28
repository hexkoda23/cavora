import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { q as run, tx, id, type Query } from "./db";
import { MAX_SERVICES, SETTINGS, clash, listNames, type Item, type Service, type Settings } from "./catalog";
import { addDays, at, dayKey, weekday } from "./time";
import { Problem } from "./http";
import type { Design } from "./lash";
import type { User } from "./auth";

export type Booking = {
  id: string; ref: string; user_id: string;
  /** The lash set when there is one, because it runs the infill clock. Otherwise the first service. */
  service_id: string;
  /** Every service in the visit, written out. */
  service_name: string; items: Item[] | null; price: number; discount: number; total: number;
  starts_at: Date; ends_at: Date; status: "booked" | "completed" | "cancelled" | "no_show"; design: Design | null; note: string; created_at: Date; cancel_key?: string | null;
};
type Span = { starts_at: Date; ends_at: Date };

export async function getSettings(q: Query = run): Promise<Settings> {
  const [r] = await q<{ value: Settings }>("select value from settings where key='studio'");
  return { ...SETTINGS, ...(r?.value ?? {}) };
}
/** Lashes only. Databases from before that may still hold other services, kept for the bookings that used them. */
export const getServices = (all = false) => run<Service>(`select * from services where category='lashes' ${all ? "" : "and active"} order by sort`);

/** Is there a free chair for the whole of [s, e)? */
function fits(s: number, e: number, busy: Span[], blocks: Span[], set: Settings) {
  if (blocks.some((b) => +b.starts_at < e && +b.ends_at > s)) return false;
  const gap = set.bufferMinutes * 6e4;
  const near = busy.filter((b) => +b.starts_at < e + gap && +b.ends_at + gap > s);
  // The number of chairs in use only rises when a visit starts, so checking those moments is enough.
  const moments = [s, ...near.map((b) => +b.starts_at).filter((t) => t > s)];
  return moments.every((t) => near.filter((b) => +b.starts_at <= t && +b.ends_at + gap > t).length < set.chairs);
}
function slotsFor(date: string, minutes: number, busy: Span[], blocks: Span[], set: Settings) {
  const h = set.hours[weekday(date)];
  if (!h) return [];
  const open = +at(date, h[0]), close = +at(date, h[1]), min = Date.now() + set.leadHours * 36e5, out: string[] = [];
  for (let s = open; s + minutes * 6e4 <= close; s += 30 * 6e4)
    if (s >= min && fits(s, s + minutes * 6e4, busy, blocks, set)) out.push(new Date(s).toISOString());
  return out;
}
async function spans(q: Query, from: Date, to: Date, except = "") {
  const busy = await q<Span>("select starts_at, ends_at from bookings where status in ('booked','completed') and starts_at < $2 and ends_at > $1 and id <> $3", [new Date(+from - 864e5), new Date(+to + 864e5), except]);
  const blocks = await q<Span>("select starts_at, ends_at from blocks where starts_at < $2 and ends_at > $1", [from, to]);
  return { busy, blocks };
}

/** The services of one visit in menu order, checked and added up. */
async function pick(q: Query, ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) throw new Problem("Choose at least one service.");
  if (unique.length > MAX_SERVICES) throw new Problem(`One visit can hold up to ${MAX_SERVICES} services.`);
  const list = await q<Service>("select * from services where id = any($1) and active and category='lashes' order by sort, id", [unique]);
  if (list.length !== unique.length) throw new Problem("One of those services is no longer on the menu.", 404);
  if (list.some((a, i) => list.slice(i + 1).some((b) => clash(a, b)))) throw new Problem("Choose one lash set for each visit.");
  return { list, minutes: list.reduce((n, s) => n + s.minutes, 0), price: list.reduce((n, s) => n + s.price, 0) };
}
export type Day = { date: string; open: boolean; slots: string[] };
export async function availability(serviceIds: string[], from: string, days: number, except = ""): Promise<Day[]> {
  const set = await getSettings();
  // Moving a visit keeps the length it was booked for, even if the menu has changed since.
  const [moving] = except ? await run<Span>("select starts_at, ends_at from bookings where id=$1", [except]) : [];
  const minutes = moving ? (+moving.ends_at - +moving.starts_at) / 6e4 : (await pick(run, serviceIds)).minutes;
  const { busy, blocks } = await spans(run, at(from, "00:00"), at(addDays(from, days), "00:00"), except);
  const last = addDays(dayKey(Date.now()), set.horizonDays);
  return Array.from({ length: days }, (_, i) => addDays(from, i)).map((date) => ({
    date, open: !!set.hours[weekday(date)], slots: date > last ? [] : slotsFor(date, minutes, busy, blocks, set),
  }));
}
export async function nextOpening(serviceId: string) {
  return (await availability([serviceId], dayKey(Date.now()), 21)).flatMap((d) => d.slots)[0] ?? null;
}

/** First visit offer: no earlier visit under this account or this phone number. */
export async function isNewClient(user: Pick<User, "id" | "phone">, q: Query = run) {
  const r = await q("select 1 from bookings b join users u on u.id=b.user_id where b.status <> 'cancelled' and (u.id=$1 or ($2 <> '' and u.phone=$2)) limit 1", [user.id, user.phone]);
  return r.length === 0;
}
function assertSlot(date: Date, minutes: number, s: { busy: Span[]; blocks: Span[] }, set: Settings) {
  const day = dayKey(date), last = addDays(dayKey(Date.now()), set.horizonDays);
  if (day > last || !slotsFor(day, minutes, s.busy, s.blocks, set).includes(date.toISOString()))
    throw new Problem("That time was just taken. Please choose another.", 409);
}
const LOCK = "select pg_advisory_xact_lock(4145)";

export async function createBooking(user: User, input: { serviceIds: string[]; start: string; design: Design | null; note: string }) {
  return tx(async (q) => {
    await q(LOCK); // One booking is written at a time, so a slot cannot be sold twice.
    const { list, minutes, price } = await pick(q, input.serviceIds), main = list.find((s) => s.refill) ?? list.find((s) => s.style) ?? list[0];
    const items: Item[] = list.map(({ id, name, price, minutes }) => ({ id, name, price, minutes })), design = list.some((s) => s.style) ? input.design : null;
    const set = await getSettings(q), start = new Date(input.start), end = new Date(+start + minutes * 6e4);
    assertSlot(start, minutes, await spans(q, at(dayKey(start), "00:00"), end), set);
    const percent = (await isNewClient(user, q)) ? set.newClientPercent : 0;
    const discount = Math.round((price * percent) / 100);
    const ref = "CV-" + Array.from({ length: 5 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[randomInt(31)]).join("");
    const [b] = await q<Booking>(
      `insert into bookings (id,ref,user_id,service_id,service_name,price,discount,total,starts_at,ends_at,design,note,items)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
      [id(), ref, user.id, main.id, listNames(list.map((s) => s.name)), price, discount, price - discount, start, end, design ? JSON.stringify(design) : null, input.note, JSON.stringify(items)]);
    if (design) await q("update users set design=$2 where id=$1", [user.id, JSON.stringify(design)]);
    return b;
  });
}

async function own(q: Query, bookingId: string, user: User) {
  const [b] = await q<Booking>("select * from bookings where id=$1 and ($2 or user_id=$3)", [bookingId, user.role === "studio", user.id]);
  return allowed(q, b, user.role === "studio");
}
async function allowed(q: Query, b: Booking | undefined, studio: boolean) {
  if (!b) throw new Problem("We could not find that appointment.", 404);
  if (b.status !== "booked") throw new Problem("This appointment can no longer be changed.");
  const set = await getSettings(q);
  if (!studio && +b.starts_at - Date.now() < set.changeHours * 36e5)
    throw new Problem(`Changes close ${set.changeHours} hours before your visit. Please contact the studio directly.`);
  return { b, set };
}
export const cancelBooking = (bookingId: string, user: User) => tx(async (q) => {
  await q(LOCK);
  const { b } = await own(q, bookingId, user);
  return (await q<Booking>("update bookings set status='cancelled' where id=$1 returning *", [b.id]))[0];
});
/** The private address in each email that lets its reader cancel that one visit without signing in. */
export async function cancelPath(b: Booking) {
  const [r] = await run<{ cancel_key: string }>("update bookings set cancel_key=coalesce(cancel_key,$2) where id=$1 returning cancel_key", [b.id, randomBytes(24).toString("base64url")]);
  return `/cancel/${r.cancel_key}`;
}
export const isCancelKey = (key: string) => /^[\w-]{32}$/.test(key);
export const cancelByKey = (key: string) => tx(async (q) => {
  await q(LOCK);
  const { b } = await allowed(q, (await q<Booking>("select * from bookings where cancel_key=$1", [key]))[0], false);
  return (await q<Booking>("update bookings set status='cancelled' where id=$1 returning *", [b.id]))[0];
});
export const moveBooking = (bookingId: string, user: User, iso: string) => tx(async (q) => {
  await q(LOCK);
  const { b, set } = await own(q, bookingId, user);
  const start = new Date(iso), minutes = (+b.ends_at - +b.starts_at) / 6e4, end = new Date(+start + minutes * 6e4);
  assertSlot(start, minutes, await spans(q, at(dayKey(start), "00:00"), end, b.id), set);
  // Old reminders belong to the old time.
  await q("delete from notifications where booking_id=$1 and kind in ('countdown','day_before','soon','studio_next')", [b.id]);
  return (await q<Booking>("update bookings set starts_at=$2, ends_at=$3 where id=$1 returning *", [b.id, start, end]))[0];
});
