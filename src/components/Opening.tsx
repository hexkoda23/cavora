"use client";
import { useEffect, useRef } from "react";
import { drawOpening } from "@/lib/lash";

/** Plays once per visit. Skipped for people who prefer less motion. */
export function Opening() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const root = document.documentElement, el = ref.current;
    const done = () => { root.classList.add("opened"); try { sessionStorage.setItem("cavora-opened", "1"); } catch {} };
    if (!el || root.classList.contains("opened")) return;
    const d = Math.min(1.5, devicePixelRatio || 1);
    el.width = innerWidth * d; el.height = innerHeight * d;
    el.parentElement!.classList.add("live");
    const c = el.getContext("2d")!, t0 = performance.now();
    const io = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
    let raf = 0;
    const tick = (now: number) => {
      const t = now - t0;
      drawOpening(c, el.width, el.height, io((t - 750) / 750), 1 + 13 * Math.max(0, Math.min(1, (t - 1350) / 850)) ** 3, Math.min(1, t / 800));
      if (t < 2220) raf = requestAnimationFrame(tick); else done();
    };
    raf = requestAnimationFrame(tick);
    const skip = () => { cancelAnimationFrame(raf); done(); };
    addEventListener("pointerdown", skip, { once: true }); addEventListener("wheel", skip, { once: true, passive: true }); addEventListener("keydown", skip, { once: true });
    return () => { cancelAnimationFrame(raf); removeEventListener("pointerdown", skip); removeEventListener("wheel", skip); removeEventListener("keydown", skip); };
  }, []);
  return <div className="opening" aria-hidden="true"><canvas ref={ref} /></div>;
}
