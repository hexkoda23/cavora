"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, message } from "@/lib/client";

type Mode = "login" | "signup" | "forgot" | "reset";
const BUTTON = { login: "Sign in", signup: "Create account", forgot: "Email me a link", reset: "Save and sign in" };

export function Fields({ mode }: { mode: Mode }) {
  const [show, setShow] = useState(false), mail = useRef<HTMLInputElement>(null), tel = useRef<HTMLInputElement>(null);
  // Details left in the welcome offer are filled in here.
  useEffect(() => { if (mode !== "signup") return; try { for (const [ref, key] of [[mail, "cavora-email"], [tel, "cavora-phone"]] as const) if (ref.current && !ref.current.value) ref.current.value = localStorage.getItem(key) ?? ""; } catch {} }, [mode]);
  return (
    <>
      {mode === "signup" && <label>Your name<input name="name" autoComplete="name" required minLength={2} maxLength={80} /></label>}
      {mode !== "reset" && <label>Email<input ref={mail} name="email" type="email" autoComplete="email" required /></label>}
      {mode === "signup" && <label>Phone or WhatsApp<input ref={tel} name="phone" type="tel" autoComplete="tel" placeholder="0803 123 4567" required /></label>}
      {mode !== "forgot" && (
        <label>{mode === "reset" ? "New password" : "Password"}
          <span className="secret"><input name="password" aria-label={mode === "reset" ? "New password" : "Password"} type={show ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? 1 : 8} /><button type="button" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button></span>
          {mode !== "login" && <small>At least 8 characters.</small>}
        </label>
      )}
    </>
  );
}
export function AuthForm({ mode, next, token }: { mode: Mode; next?: string; token?: string }) {
  const router = useRouter(), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const r = await api<{ role?: string }>(`auth/${mode}`, { ...Object.fromEntries(new FormData(e.currentTarget)), ...(token ? { token } : {}) });
      if (mode === "forgot") { setSent(true); setBusy(false); return; }
      router.push(next ?? (r.role === "studio" ? "/admin" : "/account")); router.refresh();
    } catch (x) { setErr(message(x)); setBusy(false); }
  };
  if (sent) return <p className="good" role="status">If that email has an account, a link is on its way. It works for one hour.</p>;
  const q = next ? `?next=${encodeURIComponent(next)}` : "";
  return (
    <form onSubmit={submit} className="form">
      <Fields mode={mode} />
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? "One moment" : BUTTON[mode]}</button>
      {mode === "login" && <p>New here? <Link href={`/signup${q}`}>Create an account</Link>. <Link href="/forgot">Forgot your password?</Link></p>}
      {mode === "signup" && <p>Already with us? <Link href={`/login${q}`}>Sign in</Link>.</p>}
      {mode === "forgot" && <p><Link href="/login">Back to sign in</Link></p>}
    </form>
  );
}
