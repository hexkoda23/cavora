"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, loadDesign, saveDesign } from "@/lib/client";
import type { Service } from "@/lib/catalog";
import { CURLS, DEFAULT_DESIGN, MAPS, STYLES, describe, type Design } from "@/lib/lash";
import { duration, naira } from "@/lib/time";
import { SCAN_EVENT } from "@/lib/scan";
import { Eye } from "./Eye";
import { Words } from "./Words";

export function DesignControls({ value, onChange, lockStyle }: { value: Design; onChange: (d: Design) => void; lockStyle?: boolean }) {
  const set = (p: Partial<Design>) => onChange({ ...value, ...p });
  const group = <K extends "style" | "map" | "curl">(key: K, title: string, items: Record<string, { label: string; line: string }>) => (
    <fieldset className="pick">
      <legend>{title}</legend>
      <div>{Object.entries(items).map(([k, v]) => <button type="button" key={k} aria-pressed={value[key] === k} onClick={() => set({ [key]: k } as never)}>{v.label}</button>)}</div>
      <p>{items[value[key]].line}</p>
    </fieldset>
  );
  return (
    <div className="controls">
      {!lockStyle && group("style", "Fullness", STYLES)}
      {group("map", "Shape", MAPS)}
      {group("curl", "Curl", CURLS)}
      <div className="pick">
        <label htmlFor="lash-length">Length <output>{value.length} mm</output></label>
        <input id="lash-length" type="range" min={8} max={15} step={1} value={value.length} onChange={(e) => set({ length: +e.target.value })} style={{ "--at": `${((value.length - 8) / 7) * 100}%` } as React.CSSProperties} />
        <p>{value.length <= 10 ? "Close to a natural lash." : value.length <= 13 ? "Longer than your own, still easy to wear." : "Long. Your artist will check your lashes can carry it."}</p>
      </div>
    </div>
  );
}

const QUESTIONS = [
  { q: "How much should people notice?", a: ["Barely", "Up close", "Across the room"] },
  { q: "Which is closest to your eye shape?", a: ["Almond", "Round", "Turned down", "Hooded"] },
  { q: "How do you like your lashes on a normal day?", a: ["Bare", "A little mascara", "As full as they go"] },
];
function match([much, shape, daily]: number[]): Design {
  return {
    style: much === 0 ? "classic" : much === 1 ? (daily === 0 ? "wispy" : "hybrid") : daily === 2 ? "mega" : "volume",
    map: (["natural", "cat", "squirrel", "doll"] as const)[shape],
    curl: shape === 3 ? "D" : much === 0 ? "C" : "CC",
    length: 10 + much + daily,
  };
}

export function Designer({ services, signedIn, text }: { services: Service[]; signedIn: boolean; text: { title: string; text: string } }) {
  const [d, setD] = useState<Design>(DEFAULT_DESIGN), [quiz, setQuiz] = useState<number[] | null>(null), [saved, setSaved] = useState(false);
  useEffect(() => { const s = loadDesign(); if (s && STYLES[s.style as Design["style"]]) setD(s); const h = (e: Event) => { setD((e as CustomEvent<Design>).detail); setQuiz(null); }; addEventListener(SCAN_EVENT, h); return () => removeEventListener(SCAN_EVENT, h); }, []);
  const change = (n: Design) => { setD(n); saveDesign(n); setSaved(false); };
  const svc = services.find((s) => s.id === d.style);
  const answer = (i: number) => {
    const next = [...quiz!, i];
    if (next.length === QUESTIONS.length) { change(match(next)); setQuiz(null); } else setQuiz(next);
  };
  return (
    <section id="design" className="designer lid" data-scrub="enter">
      <div className="wrap">
        <div className="head"><h2><Words>{text.title}</Words></h2><p>{text.text}</p></div>
        <div className="try">
        <div className="stage">
          <Eye design={d} label={`An eye wearing this set: ${describe(d)}`} />
          <p className="spec" aria-live="polite">{describe(d)}</p>
        </div>
        {quiz ? (
          <div className="quiz">
            <h3>{QUESTIONS[quiz.length].q}</h3>
            <div>{QUESTIONS[quiz.length].a.map((a, i) => <button key={a} onClick={() => answer(i)}>{a}</button>)}</div>
            <button className="link" onClick={() => (quiz.length ? setQuiz(quiz.slice(0, -1)) : setQuiz(null))}>{quiz.length ? "Back" : "Never mind, I'll choose"}</button>
          </div>
        ) : <DesignControls value={d} onChange={change} />}
        </div>
        <div className="act">
          {svc && <p><b>{svc.name}</b><span>{naira(svc.price)}, {duration(svc.minutes)}</span></p>}
          <Link className="btn" href={`/book?service=${svc?.id ?? "hybrid"}`}>Book this set</Link>
          {!quiz && <button className="btn ghost" onClick={() => setQuiz([])}>Help me choose</button>}
          {signedIn && <button className="link" onClick={() => api("me", { design: d }, "PATCH").then(() => setSaved(true)).catch(() => {})}>{saved ? "Saved to your account" : "Save this design"}</button>}
        </div>
      </div>
    </section>
  );
}
