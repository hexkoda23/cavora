"use client";
import Link from "next/link";
import { useState } from "react";
import type { Service } from "@/lib/catalog";
import { DEFAULT_DESIGN, type Design } from "@/lib/lash";
import { duration, naira } from "@/lib/time";
import { Eye } from "./Eye";
import { Words } from "./Words";

const LOOK: Record<string, Partial<Design>> = { classic: { map: "natural", length: 10, curl: "C" }, wispy: { map: "doll", length: 13 }, volume: { map: "cat", length: 13 }, mega: { map: "cat", length: 14, curl: "D" } };

export function Menu({ services, text }: { services: Service[]; text: { title: string } }) {
  const [on, setOn] = useState<string | null>(null);
  const cur = services.find((s) => s.id === on);
  const style = cur?.style ?? "hybrid";
  return (
    <section id="menu" className="menu lid" data-scrub="enter">
      <div className="wrap">
        <div className="show">
          <Eye theme="night" open={!!cur} bare={!!cur && !cur.style} design={{ ...DEFAULT_DESIGN, ...LOOK[style], style }} label={cur ? `${cur.name} on an open eye` : "A closed eye with a full lash line"} />
        </div>
        <div>
          <h2><Words>{text.title}</Words></h2>
          <ul>
            {services.map((s, i) => (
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
