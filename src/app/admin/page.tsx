import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BlockForm, DateJump, Mark, NewService, NextClient, Publish, RemoveLead, ServiceForm, SettingsForm, Unblock } from "@/components/StudioParts";
import { SiteEditor } from "@/components/SiteEditor";
import { currentUser } from "@/lib/auth";
import { getServices, getSettings, type Booking } from "@/lib/booking";
import { q } from "@/lib/db";
import { describe } from "@/lib/lash";
import { getDraft } from "@/lib/site-store";
import { emailReady } from "@/lib/email";
import { duration, addDays, at, dayKey, fmtDate, fmtDay, fmtLong, fmtTime, naira, relativeDay } from "@/lib/time";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };
const TABS = [["diary", "Diary"], ["website", "Website"], ["offer", "Offer sign-ups"], ["clients", "Clients"], ["menu", "Menu"], ["reviews", "Reviews"], ["settings", "Hours and details"]] as const;
const LABEL = { booked: "", completed: "Done", cancelled: "Cancelled", no_show: "No show" };
type Row = Booking & { name: string; phone: string; care_notes: string; visits: number };
const wa = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

async function Diary({ date }: { date: string }) {
  const start = at(date, "00:00"), today = dayKey(Date.now()), week = Array.from({ length: 7 }, (_, i) => addDays(date, i));
  const [rows, counts, blocks] = await Promise.all([
    q<Row>("select b.*,u.name,u.phone,u.care_notes,(select count(*)::int from bookings p where p.user_id=u.id and p.status='completed') as visits from bookings b join users u on u.id=b.user_id where b.starts_at >= $1 and b.starts_at < $2 and b.status <> 'cancelled' order by b.starts_at", [start, at(addDays(date, 1), "00:00")]),
    q<{ starts_at: Date }>("select starts_at from bookings where status <> 'cancelled' and starts_at >= $1 and starts_at < $2", [start, at(addDays(date, 7), "00:00")]),
    q<{ id: string; starts_at: Date; ends_at: Date; reason: string }>("select * from blocks where ends_at > now() order by starts_at limit 30"),
  ]);
  const total = rows.filter((r) => r.status !== "no_show").reduce((n, r) => n + r.total, 0);
  return (
    <>
      <div className="weekbar"><Link className="round" href={`/admin?date=${addDays(date, -7)}`} aria-label="Previous week">←</Link>{week.map((d) => { const n = counts.filter((c) => dayKey(c.starts_at) === d).length; return <Link key={d} href={`/admin?date=${d}`} aria-current={d === date ? "date" : undefined}><span>{d === today ? "Today" : fmtDay(at(d, "12:00"))}</span><b>{n}</b></Link>; })}<Link className="round" href={`/admin?date=${addDays(date, 7)}`} aria-label="Next week">→</Link></div>
      <div className="dayhead"><h2>{fmtLong(start)}</h2><DateJump date={date} /><p>{rows.length ? `${rows.length} ${rows.length === 1 ? "client" : "clients"}, ${naira(total)}` : ""}</p></div>
      {rows.length ? <ul className="diary">{rows.map((b) => (
        <li key={b.id} className={b.status === "booked" ? "" : "past"}>
          <time>{fmtTime(b.starts_at)}<span>{fmtTime(b.ends_at)}</span></time>
          <div><h3>{b.name}{b.visits === 0 && <em>New client</em>}{LABEL[b.status] && <em>{LABEL[b.status]}</em>}</h3><p>{b.service_name}, {naira(b.total)}{b.discount > 0 && ` after ${naira(b.discount)} off`}. {b.ref}</p>
            {b.items && b.items.length > 1 && <p>{b.items.map((i) => `${i.name} ${duration(i.minutes)}`).join(", ")}</p>}
            {b.design && <p>Design: {describe(b.design)}</p>}{b.care_notes && <p className="warn">Care: {b.care_notes}</p>}{b.note && <p className="warn">Note: {b.note}</p>}</div>
          <div className="do"><div className="row"><a href={`tel:${b.phone}`}>{b.phone}</a>{b.status === "booked" && +b.starts_at > Date.now() && <a className="btn small" target="_blank" rel="noreferrer" href={wa(b.phone, `Hello ${b.name.split(" ")[0]}, this is Cavora. A reminder of your ${b.service_name.toLowerCase()} ${relativeDay(b.starts_at)} at ${fmtTime(b.starts_at)}. Please come with clean, bare lashes. See you soon.`)}>Remind on WhatsApp</a>}</div><Mark id={b.id} status={b.status} /></div>
        </li>))}</ul> : <p className="quiet">No clients on this day yet.</p>}
      <h2>Block time</h2><BlockForm date={date} />
      {blocks.length > 0 && <ul className="visits">{blocks.map((b) => <li key={b.id}><div><b>{fmtDay(b.starts_at)}, {fmtTime(b.starts_at)} to {fmtTime(b.ends_at)}</b><span>{b.reason}</span></div><Unblock id={b.id} /></li>)}</ul>}
    </>
  );
}
async function Clients({ refillDays }: { refillDays: number }) {
  const rows = await q<{ id: string; name: string; phone: string; email: string; visits: number; spent: number; last_set: Date | null; next: Date | null }>(
    `select u.id,u.name,u.phone,u.email,count(b.id) filter (where b.status='completed')::int as visits, coalesce(sum(b.total) filter (where b.status='completed'),0)::int as spent,
     max(b.ends_at) filter (where b.status='completed' and s.refill) as last_set, min(b.starts_at) filter (where b.status='booked' and b.starts_at > now()) as next
     from users u left join bookings b on b.user_id=u.id left join services s on s.id=b.service_id where u.role='client' group by u.id order by max(b.starts_at) desc nulls last, u.created_at desc limit 300`);
  const age = (d: Date) => (Date.now() - +d) / 864e5, due = rows.filter((r) => r.last_set && !r.next && age(r.last_set) >= refillDays - 3 && age(r.last_set) < 60);
  return (
    <>
      {due.length > 0 && <><h2>Due for an infill</h2><ul className="visits">{due.map((r) => <li key={r.id}><div><b>{r.name}</b><span>{Math.floor(age(r.last_set!))} days since their set</span></div><a className="btn small" target="_blank" rel="noreferrer" href={wa(r.phone, `Hello ${r.name.split(" ")[0]}, your lashes are ready for an infill. Would you like to book this week? Cavora`)}>Invite back on WhatsApp</a></li>)}</ul></>}
      <h2>All clients</h2>
      {rows.length ? <div className="scroll"><table><thead><tr><th>Name</th><th>Contact</th><th>Visits</th><th>Spent</th><th>Next visit</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{r.name}</td><td><a href={`tel:${r.phone}`}>{r.phone}</a><br />{r.email}</td><td>{r.visits}</td><td>{naira(r.spent)}</td><td>{r.next ? `${fmtDay(r.next)}, ${fmtTime(r.next)}` : "None"}</td></tr>)}</tbody></table></div> : <p className="quiet">Clients appear here when they sign up.</p>}
    </>
  );
}
async function Leads() {
  const rows = await q<{ id: string; phone: string; email: string | null; created_at: Date; name: string | null; visits: number }>("select l.id,l.phone,l.email,l.created_at,(select u.name from users u where u.phone=l.phone limit 1) as name,(select count(*)::int from bookings b join users u on u.id=b.user_id where u.phone=l.phone and b.status<>'cancelled') as visits from leads l order by l.created_at desc limit 300");
  return <><h2>People who took the welcome offer</h2>{rows.length ? <ul className="visits">{rows.map((r) => <li key={r.id}><div><b>{r.name ?? r.email ?? r.phone}</b><span>{[r.name || r.email ? r.phone : null, r.name ? r.email : null].filter(Boolean).join(", ")}</span><span>{r.visits ? "Has booked" : r.name ? "Has an account, not booked yet" : "Not booked yet"}. Joined {fmtDate(r.created_at)}</span></div><div className="row">{!r.visits && <a className="btn small" target="_blank" rel="noreferrer" href={wa(r.phone, "Hello, this is Cavora. Your first visit offer is ready. Would you like help choosing a set or a time?")}>WhatsApp</a>}{!r.visits && r.email && <a className="btn small ghost" href={`mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent("Your first visit offer at Cavora")}`}>Email</a>}<RemoveLead id={r.id} /></div></li>)}</ul> : <p className="quiet">Emails and numbers from the welcome popup will be listed here. You can edit the popup in the Website tab.</p>}</>;
}
async function Reviews() {
  const rows = await q<{ id: string; rating: number; body: string; published: boolean; created_at: Date; name: string }>("select r.*,u.name from reviews r join users u on u.id=r.user_id order by r.created_at desc limit 100");
  return rows.length ? <ul className="visits">{rows.map((r) => <li key={r.id}><div><b>{r.name}, {r.rating} out of 5</b><span>{r.body}</span><span className="quiet">{fmtDate(r.created_at)}</span></div><Publish id={r.id} on={r.published} /></li>)}</ul> : <p className="quiet">When a client reviews a finished visit it lands here. You choose which ones show on the site.</p>;
}
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; date?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "studio") redirect("/account");
  const p = await searchParams, tab = TABS.find(([k]) => k === p.tab)?.[0] ?? "diary";
  const date = /^\d{4}-\d\d-\d\d$/.test(p.date ?? "") && !isNaN(+at(p.date!, "00:00")) ? p.date! : dayKey(Date.now()), s = await getSettings();
  return (
    <div className={`studio ${tab === "website" ? "editing" : ""}`}>
      <section className="lead"><div className="wrap"><NextClient /></div></section>
      <div className="wrap">
        <nav className="tabs" aria-label="Studio">{TABS.map(([k, t]) => <Link key={k} href={`/admin?tab=${k}`} aria-current={k === tab ? "page" : undefined}>{t}</Link>)}</nav>
        {tab === "diary" && !emailReady() && <p className="warn">Email is not connected yet, so booking emails and countdowns are not going out. Clients still see reminders on the site, and you can send them on WhatsApp from the diary.</p>}
        {tab === "diary" && <Diary date={date} />}
        {tab === "clients" && <Clients refillDays={s.refillDays} />}
        {tab === "offer" && <Leads />}
        {tab === "menu" && <>{(await getServices(true)).map((x) => <ServiceForm key={x.id} s={x} />)}<h2>Add a service</h2><NewService /></>}
        {tab === "reviews" && <Reviews />}
        {tab === "settings" && <SettingsForm s={s} />}
      </div>
      {tab === "website" && await (async () => { const d = await getDraft(); return <SiteEditor initial={d.site} changed={d.changed} />; })()}
    </div>
  );
}
