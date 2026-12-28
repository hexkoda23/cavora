"use client";
export default function ErrorPage({ reset }: { reset: () => void }) { return <section className="booked"><div className="wrap"><h1>That did not load</h1><p>Something went wrong on our side. Your bookings are safe.</p><button className="btn light" onClick={reset}>Try again</button></div></section>; }
