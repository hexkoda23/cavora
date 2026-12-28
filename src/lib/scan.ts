import type { Design } from "./lash";

type L = { x: number; y: number };
/** Points of the face map. Lids run from the inner corner to the outer corner. */
const EYES = [
  { upper: [133, 173, 157, 158, 159, 160, 161, 246, 33], lower: [133, 155, 154, 153, 145, 144, 163, 7, 33], top: 159, bottom: 145, brow: 52, iris: [469, 471] },
  { upper: [362, 398, 384, 385, 386, 387, 388, 466, 263], lower: [362, 382, 381, 380, 374, 373, 390, 249, 263], top: 386, bottom: 374, brow: 282, iris: [474, 476] },
] as const;
/** The coloured part of the eye is close to 11.7 mm across in nearly every adult, which gives a ruler. */
const IRIS_MM = 11.7;

export type EyeMap = { upper: L[]; lower: L[]; mm: number; ratio: number; tilt: number; brow: number; width: number };
export type FaceMap = { eyes: [EyeMap, EyeMap]; gap: number; turn: number };
const gap = (a: L, b: L) => Math.hypot(a.x - b.x, a.y - b.y);

export function mapFace(points: L[], w: number, h: number): FaceMap {
  const p = points.map((q) => ({ x: q.x * w, y: q.y * h }));
  const roll = Math.atan2(p[263].y - p[33].y, p[263].x - p[33].x);
  const eyes = EYES.map((e, i) => {
    const upper = e.upper.map((n) => p[n]), lower = e.lower.map((n) => p[n]), inner = upper[0], outer = upper.at(-1)!, width = gap(inner, outer);
    const raw = Math.atan2(outer.y - inner.y, (outer.x - inner.x) * (i ? 1 : -1)), tilt = (-(raw - (i ? roll : -roll)) * 180) / Math.PI;
    return { upper, lower, width, mm: gap(p[e.iris[0]], p[e.iris[1]]) / IRIS_MM, ratio: gap(p[e.top], p[e.bottom]) / width, tilt, brow: gap(p[e.brow], p[e.top]) / width };
  }) as [EyeMap, EyeMap];
  const left = gap(p[1], p[33]), right = gap(p[1], p[263]);
  return { eyes, gap: gap(p[133], p[362]) / ((eyes[0].width + eyes[1].width) / 2), turn: Math.abs(left - right) / (left + right) };
}
export type Reading = { width: number; height: number; tilt: number; ratio: number; brow: number; gap: number };
const middle = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };
/** Several frames become one reading. The middle value ignores blinks. */
export function read(frames: FaceMap[]): Reading {
  const eyes = frames.flatMap((f) => f.eyes), width = middle(eyes.map((e) => e.width / e.mm)), ratio = middle(eyes.map((e) => e.ratio));
  return { width, height: width * ratio, ratio, tilt: middle(frames.map((f) => (f.eyes[0].tilt + f.eyes[1].tilt) / 2)), brow: middle(eyes.map((e) => e.brow)), gap: middle(frames.map((f) => f.gap)) };
}
/** Turns a reading into a set, with the reason for each choice in plain words. */
export function suggest(r: Reading, style: Design["style"] = "hybrid"): { design: Design; shape: string; why: string[] } {
  const down = r.tilt < 1.5, up = r.tilt > 8, round = r.ratio > 0.4, slim = r.ratio < 0.27, low = r.brow < 0.62, why: string[] = [];
  let map: Design["map"], shape: string;
  if (down) { map = "squirrel"; shape = "Softly turned down"; why.push("Your outer corners sit a little lower, so the longest lashes stop just before them to lift."); }
  else if (round) { map = "cat"; shape = "Round"; why.push("Your eyes are open and round, so extra length at the outer corners draws them out."); }
  else if (slim) { map = "doll"; shape = "Slim almond"; why.push("Your eyes are long and slim, so extra length in the middle opens them."); }
  else if (r.gap < 1) { map = "cat"; shape = "Almond, close set"; why.push("Your eyes sit close together, so length at the outer corners balances them."); }
  else if (up) { map = "natural"; shape = "Almond, lifted"; why.push("Your eyes already lift at the corners, so an even shape follows them."); }
  else { map = r.gap > 1.32 ? "doll" : "natural"; shape = "Almond"; why.push(r.gap > 1.32 ? "Your eyes sit wide apart, so length in the middle keeps the focus there." : "Your eyes are balanced, so an even shape follows your own lash line."); }
  const curl: Design["curl"] = low ? "D" : up ? "C" : "CC";
  why.push(low ? "There is less space under your brow, so a full curl keeps the lashes clear of your lid." : up ? "A soft curl is enough, because your lash line already rises." : "A clear lift suits the space between your lashes and brow.");
  const length = Math.max(9, Math.min(13, Math.round(7.5 + r.height * 0.42) - (low ? 1 : 0)));
  why.push(`${length} mm at the longest point is in proportion to your eye opening.`);
  return { design: { style, map, curl, length }, shape, why };
}
export const SCAN_EVENT = "cavora-design";
