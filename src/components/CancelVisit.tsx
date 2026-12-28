"use client";
import Link from "next/link";
import { useState } from "react";
import { api, message } from "@/lib/client";

export function CancelVisit({ id, title, text }: { id: string; title: string; text: string }) {
  const [state, setState] = useState<"ask" | "busy" | "done">("ask"), [err, setErr] = useState("");
  const go = async () => { setState("busy"); setErr(""); try { await api("cancel", { key: id }); setState("done"); } catch (e) { setErr(message(e)); setState("ask"); } };
  if (state === "done") return <div role="status" className="said"><h1>Your visit is cancelled</h1><p>We have let the studio know. Come back whenever you are ready.</p><div className="row"><Link className="btn light" href="/book">Book another time</Link><Link href="/">Go to the home page</Link></div></div>;
  return <><h1>{title}</h1><p>{text}</p><div className="row"><button className="btn light" disabled={state === "busy"} onClick={go}>{state === "busy" ? "Cancelling" : "Yes, cancel it"}</button><Link className="btn ghost" href="/account">Keep my visit</Link></div>{err && <p className="error" role="alert">{err}</p>}</>;
}
