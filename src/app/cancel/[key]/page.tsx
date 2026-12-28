import type { Metadata } from "next";
import Link from "next/link";
import { CancelVisit } from "@/components/CancelVisit";
import { Eye } from "@/components/Eye";
import { getSettings, isCancelKey, type Booking } from "@/lib/booking";
import { q } from "@/lib/db";
import { fmtLong, fmtTime } from "@/lib/time";

export const metadata: Metadata = { title: "Cancel an appointment", robots: { index: false }, referrer: "no-referrer" };

/** Opened from an email. Only the button cancels, because mail apps open links by themselves to check them. */
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const [b] = isCancelKey(key) ? await q<Booking & { name: string }>("select b.*, split_part(u.name,' ',1) as name from bookings b join users u on u.id=b.user_id where b.cancel_key=$1", [key]) : [];
  const s = await getSettings(), left = b ? +b.starts_at - Date.now() : 0, when = b && `${fmtLong(b.starts_at)} at ${fmtTime(b.starts_at)}`;
  const contact = [s.phone, s.email].filter(Boolean).join(" or ");
  const [title, text] = !b ? ["This link does not work", "It may have been cut short. Open it again from your email, or sign in to see your appointments."]
    : b.status === "cancelled" ? ["This visit is cancelled", `${b.service_name}, ${when}. There is nothing more to do.`]
    : b.status !== "booked" || left <= 0 ? ["This visit has passed", `${b.service_name}, ${when}.`]
    : left < s.changeHours * 36e5 ? ["It is too late to cancel here", `Your visit is ${when}, and changes close ${s.changeHours} hours before. Please contact the studio directly${contact ? `: ${contact}` : ""}.`]
    : [`Cancel your visit, ${b.name}?`, `${b.service_name}, ${when}. The time goes back to other clients straight away.`];
  const open = b?.status === "booked" && left >= s.changeHours * 36e5;
  return (
    <section className="booked"><div className="wrap">
      <Eye theme="night" open={open} design={b?.design ?? undefined} label={open ? "An open eye" : "A closed eye"} />
      {open ? <CancelVisit id={key} title={title} text={text} /> : <><h1>{title}</h1><p>{text}</p><div className="row"><Link className="btn light" href="/book">Book a visit</Link><Link href="/account">Go to my account</Link></div></>}
    </div></section>
  );
}
