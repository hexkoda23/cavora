import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarLinks } from "@/components/CalendarLinks";
import { Eye } from "@/components/Eye";
import { currentUser } from "@/lib/auth";
import { getSettings, type Booking } from "@/lib/booking";
import { q } from "@/lib/db";
import { describe } from "@/lib/lash";
import { duration, fmtLong, fmtTime, naira } from "@/lib/time";

export const metadata: Metadata = { title: "You are booked" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(), { id } = await params;
  if (!user) redirect("/login");
  const [b] = await q<Booking>("select * from bookings where id=$1 and user_id=$2", [id, user.id]);
  if (!b) notFound();
  const s = await getSettings();
  return (
    <section className="booked"><div className="wrap">
      <Eye theme="night" design={b.design ?? undefined} bare={!b.design} label={b.design ? `Your design: ${describe(b.design)}` : "An open eye"} />
      <h1>See you {fmtLong(b.starts_at)}, {user.name.split(" ")[0]}</h1>
      <p>{b.service_name} at {fmtTime(b.starts_at)}. {b.discount > 0 && `Your first visit offer took ${naira(b.discount)} off. `}You pay {naira(b.total)} at the studio. {s.address && `We are at ${s.address}. `}Your reference is {b.ref}.</p>
      {b.items && b.items.length > 1 && <dl className="bill">{b.items.map((i) => <div key={i.id}><dt>{i.name}<span>{duration(i.minutes)}</span></dt><dd>{naira(i.price)}</dd></div>)}{b.discount > 0 && <div><dt>First visit offer</dt><dd>−{naira(b.discount)}</dd></div>}<div><dt>Total</dt><dd>{naira(b.total)}</dd></div></dl>}
      <CalendarLinks id={b.id} name={b.service_name} start={b.starts_at.toISOString()} end={b.ends_at.toISOString()} place={s.address} />
      <p className="quiet">We will count down with you every second day, then remind you the day before and on the day. Your calendar will too, once you add it.</p>
      <div className="row"><Link href="/account">Go to my account</Link><Link href="/book">Book another visit</Link></div>
    </div></section>
  );
}
