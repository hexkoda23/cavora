import Link from "next/link";
import type { Settings } from "@/lib/catalog";
import { Wordmark } from "./Logo";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const digits = (s: string) => s.replace(/\D/g, "").replace(/^0(?=\d{10}$)/, "234");

export function Footer({ s }: { s: Settings }) {
  const insta = s.instagram.replace(/^@|^https?:\/\/(www\.)?instagram\.com\//g, "").replace(/\/$/, "");
  return (
    <footer className="foot">
      <div className="wrap">
        <div><h2>Open</h2><dl>{[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d}><dt>{DAYS[d]}</dt><dd>{s.hours[d] ? `${s.hours[d]![0]} to ${s.hours[d]![1]}` : "Closed"}</dd></div>)}</dl></div>
        {(s.address || s.phone || s.whatsapp || s.email || insta) && (
          <div><h2>Find us</h2>
            {s.address && <p>{s.address}</p>}
            {s.phone && <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>{s.phone}</a>}
            {s.whatsapp && <a href={`https://wa.me/${digits(s.whatsapp)}`} rel="noreferrer" target="_blank">WhatsApp</a>}
            {s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}
            {insta && <a href={`https://instagram.com/${encodeURIComponent(insta)}`} rel="noreferrer" target="_blank">@{insta}</a>}
          </div>
        )}
        <div><h2>Your visit</h2><Link href="/book">Book an appointment</Link><Link href="/account">Change a booking</Link><Link href="/signup">Create an account</Link><Link href="/privacy">Privacy</Link></div>
      </div>
      <div className="rise-mark" data-rise><Wordmark className="giant" /></div>
    </footer>
  );
}
