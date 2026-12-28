import type { Metadata } from "next";
export const metadata: Metadata = { title: "Privacy" };
export default function Page() {
  return (
    <article className="prose wrap"><h1>Privacy</h1>
      <p>We keep what we need to look after your visit: your name, email, phone number, bookings, lash design, and any care notes you choose to share. The studio team can see these. If you leave your email and number in our welcome offer, we keep them to contact you about the offer until you ask us to stop.</p>
      <h2>What we use it for</h2><p>To hold your appointment, contact you about it, send reminders, and keep your treatment safe. Reviews appear on the site with your first name only, after the studio approves them.</p>
      <h2>Eye scan</h2><p>The scan runs inside your own browser. Your camera picture or photo is not sent to us or anyone else, and it is gone when you close the scan. Only the lash design you choose is kept. The scan downloads its face mapping file from Google, which sees that a download happened but not your picture.</p>
      <h2>Cookies</h2><p>One cookie keeps you signed in. We do not use advertising or tracking cookies.</p>
      <h2>Your choices</h2><p>You can edit your details or turn off email reminders in your account. To have your account deleted, ask the studio.</p>
    </article>
  );
}
