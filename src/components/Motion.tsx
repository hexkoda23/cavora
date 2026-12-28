"use client";
import { useEffect } from "react";

/**
 * Drives every scroll-linked effect on the landing page from one loop.
 * data-scrub="enter"   --p runs 0 to 1 while the block rises to the top.
 * data-scrub="through" --p runs 0 to 1 while the block crosses the screen.
 * Without this script --p keeps its resting value, so nothing is ever hidden.
 */
export function Motion() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement; root.classList.add("moving");
    const items = [...document.querySelectorAll<HTMLElement>("[data-scrub]")].map((el) => ({ el, enter: el.dataset.scrub === "enter", p: -1 }));
    const head = document.querySelector<HTMLElement>(".top"), belt = document.querySelector<HTMLElement>(".ribbon div");
    let raf = 0, y = scrollY, seenY = y, speed = 0, x = 0, half = belt ? belt.scrollWidth / 2 : 0, on = true, last = performance.now();
    const resize = () => { half = belt ? belt.scrollWidth / 2 : 0; items.forEach((i) => (i.p = -1)); };
    const beltView = new IntersectionObserver(([e]) => { on = e.isIntersecting; }); if (belt) beltView.observe(belt.parentElement!);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const ny = scrollY, moved = ny !== y; speed += ((dt ? (ny - y) / dt : 0) - speed) * Math.min(1, dt * 7); y = ny;
      if (moved || items.some((i) => i.p < 0)) {
        const vh = innerHeight, boxes = items.map((i) => i.el.getBoundingClientRect());
        items.forEach((i, n) => {
          const b = boxes[n], p = Math.min(1, Math.max(0, i.enter ? 1 - b.top / vh : (vh - b.top) / (vh + b.height)));
          if (Math.abs(p - i.p) > 0.0005) { i.p = p; i.el.style.setProperty("--p", p.toFixed(4)); }
        });
        if (head && Math.abs(y - seenY) > 8) { head.classList.toggle("tucked", y > seenY && y > 240 && !head.classList.contains("menu-open")); seenY = y; }
        root.style.setProperty("--read", (y / Math.max(1, root.scrollHeight - vh)).toFixed(4));
      }
      if (belt && on && half) {
        x = (x + dt * (46 + Math.min(900, Math.abs(speed) * 0.35)) * (speed < -40 ? -1 : 1)) % half; if (x < 0) x += half;
        belt.style.transform = `translate3d(${-x}px,0,0) skewX(${Math.max(-9, Math.min(9, speed * -0.004)).toFixed(2)}deg)`;
      }
    };
    raf = requestAnimationFrame(tick); addEventListener("resize", resize);

    // Buttons lean toward the pointer and fill from where it came in.
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches, undo: (() => void)[] = [];
    if (fine) document.querySelectorAll<HTMLElement>("main .btn").forEach((b) => {
      const move = (e: PointerEvent) => { const r = b.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2; b.style.translate = `${dx * 0.16}px ${dy * 0.26}px`; };
      const out = () => { b.style.translate = ""; };
      b.addEventListener("pointermove", move); b.addEventListener("pointerleave", out); undo.push(() => { b.removeEventListener("pointermove", move); b.removeEventListener("pointerleave", out); out(); });
    });
    const fill = (e: PointerEvent) => { const b = (e.target as Element).closest?.<HTMLElement>(".btn"); if (!b) return; const r = b.getBoundingClientRect(); b.style.setProperty("--x", `${e.clientX - r.left}px`); b.style.setProperty("--y", `${e.clientY - r.top}px`); };
    addEventListener("pointerover", fill, { passive: true });
    // The hero photo drifts a little against the pointer.
    const hero = document.querySelector<HTMLElement>(".hero"), tilt = (e: PointerEvent) => { hero?.style.setProperty("--mx", (e.clientX / innerWidth - 0.5).toFixed(3)); hero?.style.setProperty("--my", (e.clientY / innerHeight - 0.5).toFixed(3)); };
    if (fine) hero?.addEventListener("pointermove", tilt, { passive: true });
    return () => { cancelAnimationFrame(raf); beltView.disconnect(); removeEventListener("resize", resize); removeEventListener("pointerover", fill); hero?.removeEventListener("pointermove", tilt); undo.forEach((f) => f()); root.classList.remove("moving"); head?.classList.remove("tucked"); };
  }, []);
  return <i className="read" aria-hidden="true" />;
}
