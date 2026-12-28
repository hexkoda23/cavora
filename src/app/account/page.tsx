import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Countdown, ManageBooking, Profile, ReviewForm } from "@/components/AccountParts";
import { CalendarLinks } from "@/components/CalendarLinks";
import { Eye } from "@/components/Eye";
import { currentUser } from "@/lib/auth";
import { getSettings, isNewClient, type Booking } from "@/lib/booking";
import { q } from "@/lib/db";
import { DEFAULT_DESIGN, describe } from "@/lib/lash";
import { fmtDate, fmtLong, fmtTime, naira } from "@/lib/time";

export const metadata: Metadata = { title: "Your account" };
const STATUS = { booked: "Waiting to be marked", completed: "Done", cancelled: "Cancelled", no_show: "Missed" };

export default async function Page() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/account");
  if (user.role === "studio") redirect("/admin");
  const [s, rows, isNew] = await Promise.all([getSettings(), q<Booking & { reviewed: boolean; refill: boolean }>(
    "select b.*, s.refill, exists(select 1 from reviews r where r.booking_id=b.id) as reviewed from bookings b join services s on s.id=b.service_id where b.user_id=$1 order by b.starts_at desc limit 60", [user.id]), isNewClient(user)]);
  const now = Date.now(), coming = rows.filter((b) => b.status === "booked" && +b.ends_at > now).reverse(), past = rows.filter((b) => !coming.includes(b));
  const [next, ...later] = coming, last = past.find((b) => b.status === "completed" && b.refill);
  const due = last && new Date(+last.ends_at + s.refillDays * 864e5), design = next?.design ?? user.design;
  return (
    <div className="account">
      <section className="lead"><div className="wrap">
        <div>
          <h1>Hello, {user.name.split(" ")[0]}</h1>
          {next ? <><p className="big"><Countdown to={next.starts_at.toISOString()} /></p><p>until your {next.service_name.toLowerCase()} on {fmtLong(next.starts_at)} at {fmtTime(next.starts_at)}. {naira(next.total)} at the studio. Reference {next.ref}.</p>
            <CalendarLinks id={next.id} name={next.service_name} start={next.starts_at.toISOString()} end={next.ends_at.toISOString()} place={s.address} /><ManageBooking id={next.id} horizon={s.horizonDays} /><Link className="btn light again" href="/book">Book another visit</Link></>
            : due ? <><p className="big">{+due > now ? fmtLong(due) : "Infill due"}</p><p>{+due > now ? "is the best day for your next infill" : "Your last set is ready to be topped up"}, based on your set of {fmtDate(last.ends_at)}.</p><Link className="btn light" href="/book?service=infill">Book an infill</Link></>
            : <><p>{isNew && s.newClientPercent ? `Your first visit is ${s.newClientPercent}% off. It comes off when you book.` : "You have nothing booked right now."}</p><Link className="btn light" href="/book">Book a visit</Link></>}
        </div>
        <div><Eye theme="night" design={design ?? DEFAULT_DESIGN} label="Your saved lash design" /><p className="spec">{design ? describe(design) : "No design saved yet"}</p><Link href="/#design">{design ? "Change your design" : "Design your lashes"}</Link></div>
      </div></section>
      <div className="wrap cols">
        <section>
          {later.length > 0 && <><h2>Also booked</h2><ul className="visits">{later.map((b) => <li key={b.id}><div><b>{b.service_name}</b><span>{fmtLong(b.starts_at)}, {fmtTime(b.starts_at)}</span></div><span>{naira(b.total)}</span><ManageBooking id={b.id} horizon={s.horizonDays} /></li>)}</ul></>}
          <h2>Past visits</h2>
          {past.length ? <ul className="visits">{past.map((b) => <li key={b.id}><div><b>{b.service_name}</b><span>{fmtDate(b.starts_at)}. {STATUS[b.status]}</span></div><span>{naira(b.total)}</span>{b.status === "completed" && (b.reviewed ? <span className="quiet">Thank you for your review</span> : <ReviewForm bookingId={b.id} />)}</li>)}</ul> : <p className="quiet">Your visits will be listed here.</p>}
        </section>
        <section><h2>Your details</h2><Profile user={{ name: user.name, phone: user.phone, care_notes: user.care_notes, email_reminders: user.email_reminders }} /></section>
      </div>
    </div>
  );
}
