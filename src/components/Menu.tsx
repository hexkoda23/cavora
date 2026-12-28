"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { Service } from "@/lib/catalog";
import { DEFAULT_DESIGN, type Design } from "@/lib/lash";
import { duration, naira } from "@/lib/time";
import { Eye } from "./Eye";
import { Words } from "./Words";

const LOOK: Record<string, Partial<Design>> = { classic: { map: "natural", length: 10, curl: "C" }, wispy: { map: "doll", length: 13 }, volume: { map: "cat", length: 13 }, mega: { map: "cat", length: 14, curl: "D" } };
const TABS = { lashes: "Lashes", brows: "Brows", makeup: "Makeup" } as const;

export function Menu({ services, text }: { services: Service[]; text: { title: string; brows: string; makeup: string } }) {
  const tabs = (Object.keys(TABS) as (keyof typeof TABS)[]).filter((t) => services.some((s) => s.category === t));
  const [tab, setTab] = useState(tabs[0]), [on, setOn] = useState<string | null>(null);
  const list = services.filter((s) => s.category === tab), cur = list.find((s) => s.id === on);
  const style = cur?.style ?? "hybrid";
  return (
    <section id="menu" className="menu lid" data-scrub="enter">
      <div className="wrap">
        <div className="show">
          {tab === "lashes"
            ? <Eye theme="night" open={!!cur} bare={!!cur && !cur.style} design={{ ...DEFAULT_DESIGN, ...LOOK[style], style }} label={cur ? `${cur.name} on an open eye` : "A closed eye with a full lash line"} />
            : <Image src={tab === "brows" ? text.brows : text.makeup} alt={tab === "brows" ? "Brow tint being applied in the studio" : "Soft glam makeup with full lashes"} width={1000} height={1735} sizes="(max-width: 900px) 70vw, 32vw" />}
        </div>
        <div>
          <h2><Words>{text.title}</Words></h2>
          <div className="tabs" role="group" aria-label="Category">{tabs.map((t) => <button key={t} aria-pressed={t === tab} onClick={() => { setTab(t); setOn(null); }}>{TABS[t]}</button>)}</div>
          <ul>
            {list.map((s, i) => (
              <li key={s.id} data-rise style={{ "--i": i } as React.CSSProperties} onPointerEnter={() => setOn(s.id)} onFocus={() => setOn(s.id)} onPointerLeave={(e) => e.pointerType === "mouse" && setOn(null)} className={on === s.id ? "on" : ""}>
                <Link href={`/book?service=${s.id}`}>
                  <h3>{s.name}</h3><p>{s.blurb}</p><span className="price">{naira(s.price)}</span><span className="mins">{duration(s.minutes)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
