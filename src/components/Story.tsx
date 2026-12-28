"use client";
import { useEffect, useRef } from "react";
import type { Site } from "@/lib/content";
import { drawEye, targetLengths, type Design, type LashSet } from "@/lib/lash";

const DESIGN: Design = { style: "classic", map: "cat", curl: "CC", length: 13 };
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const span = (p: number, a: number, b: number) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A pinned scene driven by scroll: the lid lifts, each set grows in, then the view falls through the pupil. */
export function Story({ text }: { text: Site["story"] }) {
  const box = useRef<HTMLElement>(null), ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!, host = box.current!, c = el.getContext("2d")!, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lengths = targetLengths(DESIGN);
    let raf = 0, cur = -1, seen = false, gx = 0, gy = 0, tx = 0, ty = 0, last = 0;
    const progress = () => { if (still) return 0.68; const r = host.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); };
    const paint = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
      const goal = progress(), k = 1 - Math.exp(-14 * dt);
      cur = cur < 0 || still ? goal : cur + (goal - cur) * k;
      gx += (tx - gx) * k * 0.5; gy += (ty - gy) * k * 0.5;
      const p = cur, w = el.width, h = el.height, d = w / el.clientWidth;
      const sets: LashSet[] = [
        { style: "classic", grow: span(p, 0.16, 0.32), retention: 1 - span(p, 0.42, 0.5) },
        { style: "wispy", grow: span(p, 0.36, 0.5), retention: 1 - span(p, 0.6, 0.67) },
        { style: "mega", grow: span(p, 0.54, 0.68), retention: 1 },
      ];
      const dive = span(p, 0.76, 0.97), base = (Math.min(el.clientWidth * 1.12, el.clientHeight * 1.28) / 1000) * d * (0.9 + 0.1 * span(p, 0, 0.7));
      const s = base * Math.pow(26, dive), steady = 1 - dive;
      const cx = w / 2, cy = h * (0.5 - 0.035 * steady);
      const px = 512 + gx * 44 * steady, py = 392 + gy * 20 * steady;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
      if (dive < 1) {
        const ax = 506 + (px - 506) * dive, ay = 392 + (py - 392) * dive;
        c.setTransform(s, 0, 0, s, cx - ax * s, cy - ay * s);
        drawEye(c, { design: DESIGN, open: span(p, 0.01, 0.15), gaze: [gx * steady, gy * steady], retention: 1, grow: 1, lengths, theme: "day", sets, liner: 5 + 13 * span(p, 0.2, 0.7) });
        c.setTransform(1, 0, 0, 1, 0, 0);
      }
      const dark = span(dive, 0.72, 0.96);
      if (dark > 0) { c.globalAlpha = dark; c.fillStyle = "#0d0504"; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
      const stage = p < 0.17 ? 0 : p < 0.38 ? 1 : p < 0.56 ? 2 : 3;
      if (host.dataset.stage !== String(stage)) host.dataset.stage = String(stage);
      host.style.setProperty("--p", p.toFixed(4)); host.style.setProperty("--dive", dive.toFixed(3)); host.style.setProperty("--end", span(p, 0.93, 1).toFixed(3));
      if (seen && (Math.abs(goal - cur) > 0.0004 || Math.abs(tx - gx) + Math.abs(ty - gy) > 0.004)) raf = requestAnimationFrame(paint);
    };
    const go = () => { if (!raf && seen) { last = performance.now(); raf = requestAnimationFrame(paint); } };
    const size = new ResizeObserver(() => { const d = Math.min(1.5, devicePixelRatio || 1); el.width = Math.round(el.clientWidth * d); el.height = Math.round(el.clientHeight * d); go(); });
    size.observe(el);
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }); view.observe(host);
    const look = (e: PointerEvent) => { if (still || e.pointerType !== "mouse") return; tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; go(); };
    addEventListener("scroll", go, { passive: true }); addEventListener("pointermove", look, { passive: true });
    return () => { cancelAnimationFrame(raf); size.disconnect(); view.disconnect(); removeEventListener("scroll", go); removeEventListener("pointermove", look); };
  }, []);
  return (
    <section ref={box} id="story" className="story" data-stage="0" aria-label={text.words.join(" ")}>
      <div className="pin">
        <canvas ref={ref} role="img" aria-label="An eye opening, then wearing fuller and fuller lash sets" />
        <div className="wrap">
          <h2 aria-hidden="true">{text.words.map((w, i) => <span key={i}>{w}</span>)}</h2>
          <div className="lines">{text.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
        </div>
        <i className="meter" aria-hidden="true" />
        <p className="through" aria-hidden="true">{text.end}</p>
      </div>
    </section>
  );
}
