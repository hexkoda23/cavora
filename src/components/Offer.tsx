"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, message } from "@/lib/client";
import type { Site } from "@/lib/content";
import { Wordmark } from "./Logo";

const KEY = "cavora-offer", REST = 7 * 864e5;

/** The welcome offer. Shows once a week at most, and never again after someone joins. */
export function Offer({ offer, preview }: { offer: Site["offer"]; preview?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), [state, setState] = useState<"ask" | "busy" | "done">("ask"), [err, setErr] = useState("");
  useEffect(() => {
    const show = () => { if (ref.current && !ref.current.open && !document.querySelector("dialog[open]")) ref.current.showModal(); };
    if (preview) {
      const hear = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.cavora === "show") { if (e.data.id === "offer") show(); else ref.current?.close(); } };
      addEventListener("message", hear); return () => removeEventListener("message", hear);
    }
    try { const v = localStorage.getItem(KEY); if (v === "joined" || (v && Date.now() - +v < REST)) return; } catch {}
    const t = setTimeout(show, 2500 + offer.seconds * 1000);
    return () => clearTimeout(t);
  }, [offer.seconds, preview]);
  const remember = (v: string) => { if (!preview) try { localStorage.setItem(KEY, v); } catch {} };
  const closed = () => { let joined = false; try { joined = localStorage.getItem(KEY) === "joined"; } catch {} if (!joined) remember(String(Date.now())); };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), email = String(f.get("email")), phone = String(f.get("phone")); setErr("");
    if (preview) { setState("done"); return; }
    setState("busy");
    try { await api("leads", { email, phone }); try { localStorage.setItem("cavora-email", email); localStorage.setItem("cavora-phone", phone); } catch {} remember("joined"); setState("done"); } catch (x) { setErr(message(x)); setState("ask"); }
  };
  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} className="offer" aria-labelledby="offer-title" onClose={closed} onClick={(e) => e.target === ref.current && close()} data-lenis-prevent>
      <div className="card">
        <div className="look"><Image src={offer.image} alt="A close view of full, lifted lashes" width={900} height={900} sizes="(max-width: 760px) 100vw, 460px" /></div>
        <div className="say">
          <Wordmark />
          {state === "done" ? (
            <><h2 id="offer-title">{offer.done}</h2><p>Pick your set and a time. The discount is already in the total.</p><Link className="btn light" href="/book" onClick={close}>Book my visit</Link><button className="link" onClick={close}>Keep looking</button></>
          ) : (
            <><h2 id="offer-title">{offer.title}</h2>{offer.text && <p>{offer.text}</p>}
              <form onSubmit={submit}><label htmlFor="offer-email">Email</label><input id="offer-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={200} required /><label htmlFor="offer-phone">WhatsApp number</label><input id="offer-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0803 123 4567" required />{err && <p className="error" role="alert">{err}</p>}<button className="btn light" disabled={state === "busy"}>{state === "busy" ? "One moment" : offer.button}</button></form>
              <button className="link" onClick={close}>No thanks</button>
              <p className="fine">Cavora may email or WhatsApp you about this offer and your visits. Tell us to stop at any time. <Link href="/privacy">Privacy</Link></p></>
          )}
        </div>
        <button className="round shut" onClick={close} aria-label="Close"><svg viewBox="0 0 20 20" width="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3l14 14M17 3 3 17" /></svg></button>
      </div>
    </dialog>
  );
}
