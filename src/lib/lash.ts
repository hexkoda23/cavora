export type Design = {
  style: "classic" | "hybrid" | "wispy" | "volume" | "mega";
  map: "natural" | "cat" | "doll" | "squirrel";
  curl: "C" | "CC" | "D";
  /** Longest lash, in millimetres. */
  length: number;
};
export const DEFAULT_DESIGN: Design = { style: "hybrid", map: "cat", curl: "CC", length: 12 };

export const STYLES = {
  classic: { label: "Classic", line: "One for one. Clean and separate." },
  hybrid: { label: "Hybrid", line: "Singles and light fans, mixed." },
  wispy: { label: "Wispy", line: "Soft fans with long spikes." },
  volume: { label: "Volume", line: "Fine fans, dense and dark." },
  mega: { label: "Mega", line: "Wide fans, no gaps at all." },
} as const;
export const MAPS = {
  natural: { label: "Natural", line: "Follows your own lash line. Suits everyone." },
  cat: { label: "Cat eye", line: "Longest at the outer corner. Lifts and lengthens." },
  doll: { label: "Doll eye", line: "Longest in the middle. Opens and rounds the eye." },
  squirrel: { label: "Squirrel", line: "Peaks just before the corner. Lifts eyes that turn down." },
} as const;
export const CURLS = {
  C: { label: "C", line: "Soft bend" },
  CC: { label: "CC", line: "Clear lift" },
  D: { label: "D", line: "Full curl" },
} as const;

export const describe = (d: Design) => `${STYLES[d.style].label}, ${MAPS[d.map].label.toLowerCase()}, ${d.curl} curl, ${d.length} mm`;

const { sin, cos, PI, min, max, abs } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Share of the full length at position t, inner corner 0 to outer corner 1. */
export function mapAt(map: Design["map"], t: number) {
  switch (map) {
    case "natural": return 0.66 + 0.3 * sin(PI * min(1, t * 0.86 + 0.06));
    case "cat": return 0.52 + 0.48 * smooth(0.05, 0.9, t) - 0.08 * smooth(0.93, 1, t);
    case "doll": return 0.56 + 0.44 * sin(PI * t) ** 1.7;
    case "squirrel": return 0.54 + 0.46 * smooth(0.05, 0.7, t) - 0.3 * smooth(0.74, 1, t);
  }
}

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Hair = { t: number; turn: number; size: number; width: number; keep: number };

const cache = new Map<string, Hair[]>();
/** The individual hairs of a style. Fixed seed, so a set always looks the same. */
export function hairs(style: Design["style"] | "bare"): Hair[] {
  const hit = cache.get(style);
  if (hit) return hit;
  const r = random(style.length * 97 + style.charCodeAt(0)), out: Hair[] = [];
  const add = (t: number, n: number, spread: number, size: number, width: number) => {
    const keep = r();
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      out.push({ t, turn: k * spread + (r() - 0.5) * 0.09, size: size * (1 - 0.13 * k * k) * (0.94 + r() * 0.1), width: width * (0.9 + r() * 0.2), keep });
    }
  };
  const each = (n: number, fn: (t: number, i: number) => void) => { for (let i = 0; i < n; i++) fn(0.035 + (0.955 * (i + (r() - 0.5) * 0.35)) / (n - 1), i); };
  if (style === "bare") each(46, (t) => add(t, 1, 0, 0.5, 3));
  if (style === "classic") each(48, (t) => add(t, 1, 0, 1, 5.4));
  if (style === "hybrid") each(46, (t, i) => (i % 2 ? add(t, 1, 0, 1.03, 5.4) : add(t, 4, 0.17, 0.94, 3.6)));
  if (style === "wispy") each(48, (t, i) => (i % 6 === 2 ? add(t, 3, 0.035, 1.16, 5) : add(t, 3, 0.2, 0.7, 3.4)));
  if (style === "volume") each(54, (t) => add(t, 5, 0.2, 0.97, 3.5));
  if (style === "mega") each(60, (t) => add(t, 8, 0.27, 0.99, 3.3));
  cache.set(style, out);
  return out;
}

type P = [number, number];
type Curve = [P, P, P, P];
const OPEN: Curve = [[128, 452], [300, 212], [668, 168], [884, 398]];
const SHUT: Curve = [[128, 452], [322, 590], [690, 600], [884, 398]];
const LOWER: Curve = [[128, 452], [322, 606], [700, 616], [884, 398]];
const blend = (a: Curve, b: Curve, k: number) => a.map((p, i) => [mix(p[0], b[i][0], k), mix(p[1], b[i][1], k)]) as Curve;
const point = (c: Curve, t: number): P => {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]];
};

export type LashSet = { style: Design["style"]; grow: number; retention: number };
export type EyeState = {
  design: Design;
  /** 0 closed, 1 open. */
  open: number;
  gaze: P;
  /** 0 to 1, how much of the set is still on. */
  retention: number;
  /** 0 to 1, lashes growing in after a change. */
  grow: number;
  /** Lengths along the lid. Lets a change of map or length glide. */
  lengths?: Float32Array;
  theme: "day" | "night";
  bare?: boolean;
  /** Several sets at once, for moving from one to the next. Replaces style, grow and retention. */
  sets?: LashSet[];
  liner?: number;
};
export const SAMPLES = 32;
export function targetLengths(d: Design) {
  return Float32Array.from({ length: SAMPLES + 1 }, (_, i) => mapAt(d.map, i / SAMPLES) * d.length * 15.5);
}

const THEMES = {
  day: { lash: "#1d0c10", white: ["#fffafa", "#ecd3d5"], iris: ["#8a4a2c", "#4a2115", "#1b0a07"], pupil: "#0d0504", rim: "#e59aa6", crease: "#8d4657", shade: "178,100,118", light: "#ffffff", liner: "#1d0c10" },
  night: { lash: "#f9ccd4", white: ["#4b2a31", "#35191f"], iris: ["#d98a9b", "#b26476", "#6d3a46"], pupil: "#1a0a0e", rim: "#b26476", crease: "#b26476", shade: "178,100,118", light: "#ffe9ec", liner: "#f9ccd4" },
};

/** Draws one eye into a 1000 by 700 space. The caller sets the scale. */
export function drawEye(c: CanvasRenderingContext2D, s: EyeState) {
  const th = THEMES[s.theme], o = s.open, lid = blend(SHUT, OPEN, o);
  const path = (k: Curve, start = true) => { if (start) c.moveTo(...k[0]); c.bezierCurveTo(...k[1], ...k[2], ...k[3]); };
  const back = (k: Curve) => c.bezierCurveTo(...k[2], ...k[1], ...k[0]);

  // Shadow on the lid
  c.save();
  c.translate(530, 330); c.scale(1, 0.56);
  let g: CanvasGradient = c.createRadialGradient(0, 40, 60, 0, 0, 440);
  const depth = s.theme === "day" ? 0.62 : 0.34;
  g.addColorStop(0, `rgba(${th.shade},${depth})`); g.addColorStop(0.55, `rgba(${th.shade},${depth * 0.42})`); g.addColorStop(1, `rgba(${th.shade},0)`);
  c.fillStyle = g; c.fillRect(-520, -520, 1040, 1040);
  c.restore();

  if (o > 0.02) {
    c.save();
    c.beginPath(); path(lid); back(LOWER); c.closePath(); c.clip();
    g = c.createLinearGradient(0, 250, 0, 560); g.addColorStop(0, th.white[1]); g.addColorStop(0.35, th.white[0]); g.addColorStop(1, th.white[1]);
    c.fillStyle = g; c.fillRect(100, 150, 820, 480);
    g = c.createRadialGradient(140, 455, 4, 150, 455, 74); g.addColorStop(0, th.rim); g.addColorStop(1, `rgba(${th.shade},0)`);
    c.fillStyle = g; c.fillRect(100, 380, 160, 150);
    const x = 512 + s.gaze[0] * 44, y = 392 + s.gaze[1] * 20, R = 140;
    g = c.createRadialGradient(x, y + 34, 20, x, y, R);
    g.addColorStop(0, th.iris[0]); g.addColorStop(0.58, th.iris[1]); g.addColorStop(0.93, th.iris[2]); g.addColorStop(1, th.iris[2]);
    c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
    c.lineWidth = 1.6;
    for (let i = 0; i < 84; i++) {
      const a = (i / 84) * PI * 2, w = 0.5 + 0.5 * sin(i * 12.9898) ;
      c.strokeStyle = i % 3 ? `rgba(255,214,190,${0.05 + w * 0.13})` : "rgba(20,6,4,.22)";
      c.beginPath(); c.moveTo(x + cos(a) * 60, y + sin(a) * 60); c.lineTo(x + cos(a + 0.03) * (96 + w * 32), y + sin(a + 0.03) * (96 + w * 32)); c.stroke();
    }
    c.fillStyle = th.pupil; c.beginPath(); c.arc(x, y, 57, 0, 7); c.fill();
    c.fillStyle = th.light; c.globalAlpha = 0.95;
    c.beginPath(); c.ellipse(x - 40, y - 46, 21, 28, 0.5, 0, 7); c.fill();
    c.globalAlpha = 0.5; c.beginPath(); c.arc(x + 46, y + 50, 9, 0, 7); c.fill();
    c.globalAlpha = 1;
    // The lid and lashes shade the top of the eye
    c.strokeStyle = s.theme === "day" ? "rgba(74,24,34,.075)" : "rgba(20,6,10,.13)";
    for (let i = 0; i < 9; i++) { c.lineWidth = 16 + i * 13; c.beginPath(); path(lid); c.stroke(); }
    c.restore();
    c.lineCap = "round"; c.lineWidth = 5; c.strokeStyle = th.rim; c.globalAlpha = 0.75 * smooth(0.05, 0.4, o); c.beginPath(); path(LOWER); c.stroke(); c.globalAlpha = 1;
  }

  // Lower lashes
  c.fillStyle = th.lash; c.globalAlpha = 0.72 * smooth(0.25, 0.8, o);
  if (o > 0.25) for (let i = 0; i < 30; i++) {
    const t = 0.2 + (0.76 * i) / 29, p = point(LOWER, t), len = 26 + 20 * t + 7 * sin(i * 2.3), a = mix(PI * 0.62, PI * 0.2, t) + 0.12 * sin(i * 5.1);
    hair(c, p, [p[0] + cos(a) * len, p[1] + sin(a) * len], [p[0] + cos(a + 0.35) * len * 0.5, p[1] + sin(a + 0.35) * len * 0.55], 2.6);
  }
  c.globalAlpha = 1;

  // Crease
  const crease = blend([[196, 420], [330, 420], [660, 420], [872, 330]], [[176, 366], [322, 138], [672, 92], [908, 330]], 0.25 + o * 0.75);
  c.lineCap = "round"; c.strokeStyle = th.crease;
  c.globalAlpha = 0.28; c.lineWidth = 16; c.beginPath(); path(crease); c.stroke();
  c.globalAlpha = 0.85; c.lineWidth = 4.5; c.beginPath(); path(crease); c.stroke(); c.globalAlpha = 1;

  // Lash line, thicker toward the outer corner
  const heavy = s.liner ?? (s.bare ? 5 : s.design.style === "mega" ? 20 : s.design.style === "volume" ? 15 : 10);
  c.fillStyle = th.liner; c.beginPath(); path(lid);
  c.bezierCurveTo(lid[2][0] + 4, lid[2][1] - heavy * 1.5, lid[1][0], lid[1][1] - heavy, lid[0][0], lid[0][1]); c.closePath(); c.fill();
  c.lineWidth = 3; c.strokeStyle = th.liner; c.beginPath(); path(lid); c.stroke();

  // Lashes. Turning the lid moves the tips from pointing down, through facing you, to pointing up.
  const lengths = s.lengths ?? targetLengths(s.design), lift = mix(-0.74, 1, o);
  const bend = { C: 0.12, CC: 0.24, D: 0.38 }[s.design.curl];
  const draw = (set: Hair[], fixed?: number, grow = s.grow, retention = s.retention) => {
    for (const h of set) {
      if (!fixed && h.keep > retention) continue;
      const g = fixed ? 1 : smooth(h.t * 0.5, h.t * 0.5 + 0.5, grow);
      if (g <= 0) continue;
      const k = h.t * SAMPLES, i = min(SAMPLES - 1, k | 0);
      const len = (fixed ?? mix(lengths[i], lengths[i + 1], k - i)) * h.size * g;
      const side = (h.t - 0.4) * 2, a = mix(-2.32, -0.5, h.t) + h.turn - side * bend * 0.55, p = point(lid, h.t);
      const dx = cos(a), dy = sin(a);
      hair(c, p, [p[0] + dx * len, p[1] + dy * len * lift],
        [p[0] + dx * len * 0.5 + side * len * (0.1 + bend * 0.62), p[1] + dy * len * lift * (0.42 - bend * 0.3)], h.width);
    }
  };
  c.fillStyle = th.lash;
  c.beginPath();
  draw(hairs("bare"), 78);
  if (s.sets) s.sets.forEach((x) => { if (x.grow > 0 && x.retention > 0) draw(hairs(x.style), undefined, x.grow, x.retention); });
  else if (!s.bare) draw(hairs(s.design.style));
  c.fill();
}

/** One tapered hair, added to the current path. */
function hair(c: CanvasRenderingContext2D, a: P, tip: P, k: P, w: number) {
  const solo = c.globalAlpha < 1;
  if (solo) c.beginPath();
  const dx = tip[0] - a[0], dy = tip[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w * 0.5, ny = (dx / l) * w * 0.5;
  c.moveTo(a[0] + nx, a[1] + ny);
  c.quadraticCurveTo(k[0] + nx * 0.85, k[1] + ny * 0.85, tip[0], tip[1]);
  c.quadraticCurveTo(k[0] - nx * 0.85, k[1] - ny * 0.85, a[0] - nx, a[1] - ny);
  c.closePath();
  if (solo) c.fill();
}
export const near = (a: number, b: number, e = 0.002) => abs(a - b) < e;

/** The opening moment: a plum screen with a closed eye that opens onto the page. */
export function drawOpening(c: CanvasRenderingContext2D, w: number, h: number, open: number, zoom: number, grow: number) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
  c.fillStyle = "#281317"; c.fillRect(0, 0, w, h);
  const k = (min(w * 0.86, h * 1.1) / 1000) * zoom;
  c.setTransform(k, 0, 0, k, w / 2 - 506 * k, h / 2 - mix(500, 425, open) * k);
  const lid = blend(SHUT, OPEN, open);
  if (open > 0.01) {
    c.globalCompositeOperation = "destination-out";
    c.beginPath(); c.moveTo(...lid[0]); c.bezierCurveTo(...lid[1], ...lid[2], ...lid[3]); c.bezierCurveTo(...LOWER[2], ...LOWER[1], ...LOWER[0]); c.closePath(); c.fill();
    c.globalCompositeOperation = "source-over";
  }
  const alpha = 1 - smooth(1.4, 4, zoom);
  if (alpha <= 0) return;
  c.fillStyle = c.strokeStyle = `rgba(249,204,212,${alpha})`; c.lineCap = "round"; c.lineWidth = 6;
  c.beginPath(); c.moveTo(...lid[0]); c.bezierCurveTo(...lid[1], ...lid[2], ...lid[3]);
  c.setLineDash([1000 * smooth(0, 0.6, grow), 2000]); c.stroke(); c.setLineDash([]);
  const lift = mix(-0.8, 1, open), len = targetLengths({ ...DEFAULT_DESIGN, length: 11 });
  c.beginPath();
  for (const e of hairs("hybrid")) {
    const g = smooth(e.t * 0.5, e.t * 0.5 + 0.5, grow); if (g <= 0) continue;
    const p = point(lid, e.t), l = len[(e.t * SAMPLES) | 0] * e.size * g, side = (e.t - 0.4) * 2, a = mix(-2.32, -0.5, e.t) + e.turn, dx = cos(a), dy = sin(a);
    hair(c, p, [p[0] + dx * l, p[1] + dy * l * lift], [p[0] + dx * l * 0.5 + side * l * 0.24, p[1] + dy * l * lift * 0.36], e.width);
  }
  c.fill();
}

/** Draws a set along a real lid. Points run from the inner to the outer corner, in canvas pixels. */
export function drawOnLid(c: CanvasRenderingContext2D, lid: { x: number; y: number }[], d: Design, mm: number, ratio: number, grow: number) {
  const a0 = lid[0], b0 = lid[lid.length - 1], wide = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, ux = (b0.x - a0.x) / wide, uy = (b0.y - a0.y) / wide;
  // "Up" points from the corners toward the brow, whichever way the head is tilted.
  let vx = -uy, vy = ux; if (vy > 0) { vx = -vx; vy = -vy; }
  const walk = [0]; for (let i = 1; i < lid.length; i++) walk.push(walk[i - 1] + Math.hypot(lid[i].x - lid[i - 1].x, lid[i].y - lid[i - 1].y));
  const total = walk[walk.length - 1], on = (t: number): P => { const s = t * total; let i = 1; while (i < lid.length - 1 && walk[i] < s) i++; const k = (s - walk[i - 1]) / (walk[i] - walk[i - 1] || 1); return [mix(lid[i - 1].x, lid[i].x, k), mix(lid[i - 1].y, lid[i].y, k)]; };
  const lift = mix(-0.7, 1, smooth(0.07, 0.22, ratio)), bend = { C: 0.12, CC: 0.24, D: 0.38 }[d.curl];
  c.fillStyle = "rgba(18,8,10,.93)"; c.strokeStyle = "rgba(18,8,10,.8)"; c.lineCap = c.lineJoin = "round";
  c.lineWidth = mm * (d.style === "mega" ? 0.75 : d.style === "volume" ? 0.6 : 0.38) * grow;
  if (grow > 0.02) { c.beginPath(); for (let i = 0; i <= 24; i++) { const p = on(0.06 + (0.94 * i) / 24); if (i) c.lineTo(...p); else c.moveTo(...p); } c.stroke(); }
  c.beginPath();
  for (const h of hairs(d.style)) {
    const t = 0.05 + h.t * 0.95, g = smooth(h.t * 0.5, h.t * 0.5 + 0.5, grow); if (g <= 0) continue;
    // Seen from the front a lash looks a little shorter than it measures.
    const len = mapAt(d.map, h.t) * d.length * mm * 0.8 * h.size * g, side = (h.t - 0.4) * 2, a = mix(-2.1, -0.5, h.t) + h.turn - side * bend * 0.55, p = on(t);
    const du = cos(a) * len, dv = -sin(a) * len * lift, ku = du * 0.5 + side * len * (0.1 + bend * 0.62), kv = dv * (0.42 - bend * 0.3);
    hair(c, p, [p[0] + ux * du + vx * dv, p[1] + uy * du + vy * dv], [p[0] + ux * ku + vx * kv, p[1] + uy * ku + vy * kv], Math.max(0.7, mm * 0.045 * h.width));
  }
  c.fill();
}
