"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { fmtDay, fmtTime } from "@/lib/time";
import { Mark, Wordmark } from "./Logo";

type Note = { id: string; title: string; body: string; read_at: string | null; created_at: string };
const LINKS = [["/#scan", "Eye scan"], ["/#design", "Design your lashes"], ["/#menu", "Menu and prices"], ["/#days", "Free days"], ["/#infill", "Infill clock"], ["/#care", "Care"]] as const;

export function Header({ user, hidden }: { user: { name: string; role: string } | null; hidden: string[] }) {
  const path = usePathname(), router = useRouter();
  const [menu, setMenu] = useState(false), [bell, setBell] = useState(false), [notes, setNotes] = useState<Note[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const load = useCallback(() => { if (user) api<{ notes?: Note[] }>("me").then((r) => setNotes(r.notes ?? [])).catch(() => {}); }, [user]);
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load, path]);
  useEffect(() => { setMenu(false); setBell(false); }, [path]);
  useEffect(() => {
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) { setBell(false); if (e instanceof KeyboardEvent) setMenu(false); } };
    addEventListener("pointerdown", close); addEventListener("keydown", close);
    return () => { removeEventListener("pointerdown", close); removeEventListener("keydown", close); };
  }, []);
  const unread = notes.filter((n) => !n.read_at).length;
  const openBell = () => {
    setBell(!bell);
    if (!bell && unread) api("me", { readNotes: true }, "PATCH").then(() => setTimeout(load, 2500)).catch(() => {});
  };
  const out = async () => { await api("auth/logout", {}).catch(() => {}); router.push("/"); router.refresh(); };
  const home = user?.role === "studio" ? "/admin" : "/account";

  return (
    <header className={`top ${path === "/" ? "over" : ""} ${menu ? "menu-open" : ""}`}>
      <Link href="/" className="brand" aria-label="Cavora home"><Mark /><Wordmark /></Link>
      <nav id="site-menu" aria-label="Main">
        {LINKS.filter(([h]) => !hidden.includes(h.slice(2))).map(([h, t]) => <Link key={h} href={h} onClick={() => setMenu(false)}>{t}</Link>)}
        {user ? <button className="only-small link" onClick={out}>Sign out</button> : <Link className="only-small" href="/login">Sign in</Link>}
      </nav>
      <div className="tools">
        {user && (
          <div className="bell" ref={box}>
            <button className="round" onClick={openBell} aria-expanded={bell} aria-label={unread ? `Reminders, ${unread} new` : "Reminders"}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9ZM10 20a2.2 2.2 0 0 0 4 0" /></svg>
              {unread > 0 && <i>{unread}</i>}
            </button>
            {bell && (
              <div className="notes" role="dialog" aria-label="Reminders" data-lenis-prevent>
                {notes.length ? notes.map((n) => <article key={n.id} className={n.read_at ? "" : "new"}><b>{n.title}</b><p>{n.body}</p><time>{fmtDay(n.created_at)}, {fmtTime(n.created_at)}</time></article>)
                  : <p className="quiet">Nothing yet. Booking updates and reminders will show up here.</p>}
              </div>
            )}
          </div>
        )}
        {user ? <><Link href={home} className="plain">{user.role === "studio" ? "Admin" : user.name.split(" ")[0]}</Link>{path.startsWith("/account") || path.startsWith("/admin") ? <button className="plain wide-only link" onClick={out}>Sign out</button> : null}</>
          : <Link href="/login" className="plain wide-only">Sign in</Link>}
        {user?.role !== "studio" && <Link href="/book" className="btn small">Book</Link>}
        <button className="round burger" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="site-menu" aria-label={menu ? "Close menu" : "Open menu"}><span /><span /></button>
      </div>
    </header>
  );
}
