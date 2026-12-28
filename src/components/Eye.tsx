"use client";
import { useEffect, useRef } from "react";
import { DEFAULT_DESIGN, SAMPLES, drawEye, near, targetLengths, type Design } from "@/lib/lash";

type Props = {
  design?: Design;
  theme?: "day" | "night";
  /** true stays open and alive, false rests closed. */
  open?: boolean;
  retention?: number;
  bare?: boolean;
  label: string;
  className?: string;
};

/** A living eye. It only repaints while something is moving and it is on screen. */
export function Eye({ design = DEFAULT_DESIGN, theme = "day", open = true, retention = 1, bare = false, label, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const want = useRef({ design, theme, open, retention, bare });
  const wake = useRef<() => void>(() => {});
  want.current = { design, theme, open, retention, bare };

  useEffect(() => {
    const el = ref.current!, c = el.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const w = want.current;
    const s = { open: w.open ? (still ? 1 : 0) : 0, gx: 0, gy: 0, tx: 0, ty: 0, retention: w.retention, grow: 1, lengths: targetLengths(w.design), style: w.design.style };
    let raf = 0, last = 0, seen = false, blink = 0, timer: ReturnType<typeof setTimeout>;

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
      const { design, theme, open, retention, bare } = want.current;
      const ease = (a: number, b: number, k: number) => (still ? b : a + (b - a) * (1 - Math.exp(-k * dt)));
      if (s.style !== design.style) { s.style = design.style; s.grow = still ? 1 : 0; }
      s.grow = Math.min(1, s.grow + dt * 1.7);
      blink = Math.max(0, blink - dt * 5.2);
      const lid = blink > 0 ? Math.abs(blink - 0.5) * 2 : 1;
      s.open = ease(s.open, open ? 1 : 0, open ? 5.5 : 9);
      s.gx = ease(s.gx, s.tx, 7); s.gy = ease(s.gy, s.ty, 7);
      s.retention = ease(s.retention, retention, 12);
      const goal = targetLengths(design);
      let moving = blink > 0 || s.grow < 1 || !near(s.open, open ? 1 : 0) || !near(s.gx, s.tx) || !near(s.gy, s.ty) || !near(s.retention, retention);
      for (let i = 0; i <= SAMPLES; i++) { s.lengths[i] = ease(s.lengths[i], goal[i], 9); if (!near(s.lengths[i], goal[i], 0.2)) moving = true; }
      const k = el.width / 1000;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height); c.setTransform(k, 0, 0, k, 0, 0);
      drawEye(c, { design, theme, bare, open: s.open * lid, gaze: [s.gx, s.gy], retention: s.retention, grow: s.grow, lengths: s.lengths });
      if (moving && seen) raf = requestAnimationFrame(frame);
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    wake.current = go;

    const size = new ResizeObserver(() => {
      const d = Math.min(2, devicePixelRatio || 1);
      el.width = Math.round(el.clientWidth * d); el.height = Math.round(el.clientWidth * 0.7 * d); go();
    });
    size.observe(el);
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); });
    view.observe(el);
    const look = (e: PointerEvent) => {
      if (!seen || still || !want.current.open) return;
      const b = el.getBoundingClientRect();
      s.tx = Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / (innerWidth * 0.42)));
      s.ty = Math.max(-1, Math.min(1, (e.clientY - b.top - b.height / 2) / (innerHeight * 0.5)));
      go();
    };
    addEventListener("pointermove", look, { passive: true });
    const later = () => {
      timer = setTimeout(() => { if (seen && !still && want.current.open && s.open > 0.95 && s.grow === 1) { blink = 1; go(); } later(); }, 2800 + Math.random() * 3600);
    };
    later();
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); size.disconnect(); view.disconnect(); removeEventListener("pointermove", look); };
  }, []);

  useEffect(() => wake.current(), [design, theme, open, retention, bare]);
  return <canvas ref={ref} role="img" aria-label={label} className={`eye ${className ?? ""}`} />;
}
