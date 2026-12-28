"use client";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, saveDesign } from "@/lib/client";
import { STYLES, describe, drawOnLid, type Design } from "@/lib/lash";
import { SCAN_EVENT, mapFace, read, suggest, type FaceMap, type Reading } from "@/lib/scan";
import { DesignControls } from "./Designer";
import { Words } from "./Words";

const MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
let engine: Promise<FaceLandmarker> | null = null, plain = false;
/** Loaded only when someone starts a scan. Everything it sees stays in this browser. */
function getEngine() {
  engine ??= (async () => {
    // The engine reports a normal start as an error. Everything else still comes through.
    const loud = console.error; console.error = (...m) => { if (!String(m[0]).startsWith("INFO:")) loud(...m); };
    const { FaceLandmarker: F, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/scan");
    const make = (delegate: "GPU" | "CPU") => F.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "IMAGE", numFaces: 1 });
    return plain ? make("CPU") : make("GPU").catch(() => make("CPU"));
  })();
  engine.catch((e) => { console.error("The eye scan could not load:", e); engine = null; });
  return engine;
}
/** Some phones accept the graphics chip and then fail on the first picture. This starts over without it, once. */
function withoutGpu() {
  if (plain) return null;
  plain = true; engine?.then((e) => e.close()).catch(() => {}); engine = null;
  return getEngine();
}
const NO_LOAD = "The scan could not load. Please try again in a moment, or use a photo.";
const NEED = 26;
type Step = "loading" | "live" | "result" | "problem";
type Result = { reading: Reading; map: FaceMap; shape: string; why: string[] };

function ScanDialog({ source, onClose }: { source: "camera" | File; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLCanvasElement>(null), photo = useRef<HTMLCanvasElement | null>(null), pick = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState(source), [turn, setTurn] = useState(0), [step, setStep] = useState<Step>("loading"), [tip, setTip] = useState("Getting the scan ready"), [result, setResult] = useState<Result | null>(null), [design, setDesign] = useState<Design | null>(null), [worn, setWorn] = useState(true), [done, setDone] = useState(0);
  const shown = useRef({ design, grow: 0, near: 0 });
  useEffect(() => { dlg.current?.showModal(); }, []);

  const size = useCallback((w: number, h: number) => { const c = canvas.current!; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c.getContext("2d")!; }, []);
  /** Fine lines that trace the lids while measuring. */
  const trace = (c: CanvasRenderingContext2D, m: FaceMap, amount: number, time: number) => {
    for (const e of m.eyes) {
      c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = "#ffd9e0"; c.lineWidth = Math.max(1.2, e.mm * 0.16);
      for (const line of [e.upper, e.lower]) { const n = 1 + Math.floor(amount * (line.length - 1)); c.beginPath(); line.slice(0, n + 1).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); }
      c.fillStyle = "#fff"; const dot = e.upper[Math.floor((time / 90) % e.upper.length)]; c.beginPath(); c.arc(dot.x, dot.y, e.mm * 0.42, 0, 7); c.fill();
      const a = e.upper[0], b = e.upper[e.upper.length - 1], up = e.mm * 12 * -1; c.globalAlpha = 0.6 * amount; c.lineWidth *= 0.6;
      c.beginPath(); c.moveTo(a.x, a.y + up); c.lineTo(b.x, b.y + up); [a, b].forEach((p) => { c.moveTo(p.x, p.y + up - e.mm); c.lineTo(p.x, p.y + up + e.mm); }); c.stroke(); c.globalAlpha = 1;
    }
  };
  const finish = useCallback((frames: FaceMap[], last: FaceMap, still: HTMLCanvasElement) => {
    const reading = read(frames), s = suggest(reading); photo.current = still; shown.current.grow = shown.current.near = 0;
    setResult({ reading, map: last, shape: s.shape, why: s.why }); setDesign(s.design); setStep("result");
  }, []);

  useEffect(() => {
    let live = true, raf = 0, stream: MediaStream | null = null;
    const stop = () => { live = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
    const fail = (t: string) => { if (live) { setTip(t); setStep("problem"); } };
    setStep("loading"); setTip("Getting the scan ready"); setDone(0); setResult(null);
    (async () => {
      if (src !== "camera") {
        const bmp = await createImageBitmap(src).catch(() => null); if (!bmp) return fail("That file is not a picture we can read. Try a JPG or PNG.");
        const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), still = document.createElement("canvas"); still.width = Math.round(bmp.width * k); still.height = Math.round(bmp.height * k);
        still.getContext("2d")!.drawImage(bmp, 0, 0, still.width, still.height);
        const f = await getEngine().catch(() => null); if (!live) return; if (!f) return fail(NO_LOAD);
        await f.setOptions({ runningMode: "IMAGE" });
        let found; try { found = f.detect(still); } catch { found = (await withoutGpu()?.catch(() => null))?.detect(still); if (live && !found) return fail(NO_LOAD); }
        const face = found?.faceLandmarks[0]; if (!live) return; if (!face) return fail("We could not find a face in that photo. Use a clear one taken from the front.");
        const m = mapFace(face, still.width, still.height);
        if (Math.max(m.eyes[0].ratio, m.eyes[1].ratio) < 0.14) return fail("Your eyes look closed in that photo. Use one with them open.");
        if (m.turn > 0.3) return fail("That photo is taken from the side. Use one where you face the camera.");
        const c = size(still.width, still.height), t0 = performance.now(); setStep("live"); setTip("Measuring your eyes");
        const run = (now: number) => { if (!live) return; const a = Math.min(1, (now - t0) / 1600); c.drawImage(still, 0, 0); trace(c, m, a, now); setDone(a); if (a < 1) raf = requestAnimationFrame(run); else finish([m], m, still); };
        raf = requestAnimationFrame(run); return;
      }
      if (!navigator.mediaDevices?.getUserMedia) return fail("This browser cannot open a camera here. Use a photo instead.");
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); }
      catch (e) { return fail((e as Error).name === "NotAllowedError" ? "The camera is blocked. Allow it in your browser, or use a photo instead." : "We could not find a camera. Use a photo instead."); }
      if (!live) return stop();
      stream.getVideoTracks()[0]?.addEventListener("ended", () => { if (live) { stop(); setTip("The camera stopped. Try again, or use a photo."); setStep("problem"); } });
      const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = stream; await v.play().catch(() => {});
      const still = document.createElement("canvas"), sc = still.getContext("2d")!; let f: FaceLandmarker | null = null, broken = false;
      const ready = (p: Promise<FaceLandmarker> | null) => { if (!p) { broken = true; return; } p.then(async (e) => { await e.setOptions({ runningMode: "VIDEO" }); f = e; }).catch(() => { broken = true; }); };
      ready(getEngine());
      const frames: FaceMap[] = []; let when = -1; setStep("live"); setTip("Getting the scan ready");
      const run = () => {
        if (!live) return; raf = requestAnimationFrame(run);
        if (broken) { fail(NO_LOAD); return stop(); }
        if (!v.videoWidth) return;
        // Mirrored, the way people know their own face.
        still.width = v.videoWidth; still.height = v.videoHeight; sc.setTransform(-1, 0, 0, 1, still.width, 0); sc.drawImage(v, 0, 0); sc.setTransform(1, 0, 0, 1, 0, 0);
        const c = size(still.width, still.height); c.drawImage(still, 0, 0);
        const now = performance.now(); if (!f || now <= when) return; when = now;
        let found; try { found = f.detectForVideo(still, now); } catch { f = null; ready(withoutGpu()); return setTip("Getting the scan ready"); }
        const face = found.faceLandmarks[0];
        if (!face) return setTip("Bring your face into the frame");
        const m = mapFace(face, still.width, still.height), px = Math.min(m.eyes[0].width, m.eyes[1].width);
        trace(c, m, Math.min(1, frames.length / 12), now);
        if (px < still.width * 0.075) return setTip("Come a little closer");
        if (m.turn > 0.12) return setTip("Look straight at the camera");
        if (Math.min(m.eyes[0].ratio, m.eyes[1].ratio) < 0.16) return setTip("Keep your eyes open and relaxed");
        frames.push(m); setTip("Hold still"); setDone(frames.length / NEED);
        if (frames.length >= NEED) { cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); finish(frames, m, still); live = false; }
      };
      raf = requestAnimationFrame(run);
    })();
    return stop;
  }, [src, turn, size, finish]);

  // Lashes grow onto the still picture, and follow every change to the design.
  useEffect(() => {
    if (step !== "result" || !result || !photo.current || !design) return;
    if (shown.current.design?.style !== design.style) shown.current.grow = 0;
    shown.current.design = design;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches, img = photo.current, el = canvas.current!; let raf = 0, last = performance.now(), w = 0, h = 0;
    const [a, b] = result.map.eyes, mid = { x: (a.upper[4].x + b.upper[4].x) / 2, y: (a.upper[4].y + b.upper[4].y) / 2 }, span = Math.hypot(a.upper[8].x - b.upper[8].x, a.upper[8].y - b.upper[8].y);
    const frame = () => {
      const box = el.parentElement!.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2); w = Math.max(1, Math.round(box.width * k)); h = Math.max(1, Math.round(box.height * k)); return size(w, h);
    };
    /** From the whole picture to a close view of the eyes, always inside the picture. */
    const crop = (t: number) => {
      const full = Math.min(img.width, (img.height * w) / h), near = Math.min(full, span / 0.7), cw = full + (near - full) * t, ch = (cw * h) / w;
      const at = (m: number, whole: number, part: number) => Math.max(0, Math.min(whole - part, m - part / 2)); return { x: at(mid.x, img.width, cw), y: at(mid.y - ch * 0.04, img.height, ch), cw, ch };
    };
    const run = (now: number) => {
      const dt = now - last; last = now;
      const near = (shown.current.near = still ? 1 : Math.min(1, shown.current.near + dt / 1500)), g = (shown.current.grow = still ? 1 : near < 0.55 ? 0 : Math.min(1, shown.current.grow + dt / 1000));
      const c = frame(), v = crop(1 - (1 - near) ** 4), k = w / v.cw; c.imageSmoothingQuality = "high"; c.drawImage(img, v.x, v.y, v.cw, v.ch, 0, 0, w, h);
      if (worn && g > 0) for (const e of result.map.eyes) drawOnLid(c, e.upper.map((p) => ({ x: (p.x - v.x) * k, y: (p.y - v.y) * k })), design, e.mm * k, e.ratio, g);
      if (g < 1 || near < 1) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run); const again = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(run); };
    addEventListener("resize", again); return () => { cancelAnimationFrame(raf); removeEventListener("resize", again); };
  }, [step, result, design, worn, size]);

  const keep = () => { if (!design) return; saveDesign(design); dispatchEvent(new CustomEvent(SCAN_EVENT, { detail: design })); api("me", { design }, "PATCH").catch(() => {}); };
  const close = () => dlg.current?.close();
  const chosen = design ? STYLES[design.style].label.toLowerCase() : "";
  return (
    <dialog ref={dlg} className={`scanner ${step}`} aria-labelledby="scan-title" onClose={onClose} data-lenis-prevent>
      <div className="view-eye">
        <canvas ref={canvas} role="img" aria-label={step === "result" && design ? `Your eyes wearing ${describe(design)}` : "Camera view"} />
        {step === "live" && <svg className="aim" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H100V100H0ZM4 50C24 12 76 12 96 50 76 88 24 88 4 50Z" fillRule="evenodd" /></svg>}
        {step !== "result" && step !== "problem" && <div className="tip"><p role="status">{tip}</p><i style={{ transform: `scaleX(${done})` }} /></div>}
        {step === "result" && <button className="btn small light swap" onClick={() => setWorn(!worn)}>{worn ? "See without" : "See with lashes"}</button>}
      </div>
      {step === "problem" && <div className="told"><h2 id="scan-title">Let us try that again</h2><p role="alert">{tip}</p><div className="row"><button className="btn light" onClick={() => pick.current?.click()}>Use a photo</button>{src === "camera" ? <button className="btn ghost" onClick={() => setTurn(turn + 1)}>Try again</button> : <button className="btn ghost" onClick={() => setSrc("camera")}>Use my camera</button>}</div></div>}
      {step === "result" && result && design && (
        <div className="told">
          <h2 id="scan-title">{result.shape}</h2>
          <dl><div><dd>{result.reading.width.toFixed(0)} mm</dd><dt>eye width</dt></div><div><dd>{result.reading.height.toFixed(0)} mm</dd><dt>opening</dt></div><div><dd>{result.reading.tilt > 0 ? "+" : ""}{result.reading.tilt.toFixed(0)}°</dd><dt>corner lift</dt></div></dl>
          <ul>{result.why.map((x) => <li key={x}>{x}</li>)}</ul>
          <DesignControls value={design} onChange={setDesign} />
          <div className="row"><Link className="btn light" href={`/book?service=${design.style}`} onClick={() => { keep(); close(); }}>Book this {chosen} set</Link><button className="btn ghost" onClick={() => { keep(); close(); setTimeout(() => document.getElementById("design")?.scrollIntoView({ behavior: "smooth" }), 80); }}>Open in the designer</button></div>
          <p className="fine">Measurements are close estimates from one picture. Your artist checks your eyes and lashes in person.</p>
        </div>
      )}
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setSrc(f); }} />
      <button className="round shut" onClick={close} aria-label="Close the scan"><svg viewBox="0 0 20 20" width="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3l14 14M17 3 3 17" /></svg></button>
    </dialog>
  );
}

export function Scan({ text }: { text: { title: string; text: string; button: string } }) {
  const [src, setSrc] = useState<"camera" | File | null>(null), file = useRef<HTMLInputElement>(null);
  return (
    <section id="scan" className="scan lid" data-scrub="enter">
      <div className="demo" data-scrub="through" aria-hidden="true">
        <Image src="/brand/eye.jpg" alt="" width={900} height={900} sizes="(max-width: 900px) 100vw, 50vw" />
        <svg viewBox="0 0 900 900" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#fff" strokeLinecap="round">
          <g strokeWidth="4"><path pathLength="1" d="M226 528C290 452 390 440 480 456 580 474 640 540 686 578" /><path pathLength="1" d="M240 540C330 612 440 612 520 600 590 590 640 590 686 578" /><circle pathLength="1" cx="462" cy="535" r="84" /><path pathLength="1" d="M76 320C140 180 230 116 330 118 480 122 610 190 690 290" /></g>
          <g className="rule" strokeWidth="2.5"><path pathLength="1" d="M226 700V740M226 720H686M686 700V740" /><path pathLength="1" d="M770 450H810M790 450V604M770 604H810" /></g>
          <g className="dots" fill="#fff" stroke="none">{[[226, 528], [310, 462], [480, 456], [600, 506], [686, 578], [520, 600], [380, 604], [462, 535]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="8" />)}</g>
        </svg>
      </div>
      <div className="wrap"><div>
        <h2><Words>{text.title}</Words></h2>
        <p>{text.text}</p>
        <div className="row"><button className="btn light" onClick={() => setSrc("camera")}>{text.button}</button><button className="btn ghost" onClick={() => file.current?.click()}>Use a photo</button></div>
        <p className="fine">Your picture stays on this device. It is never uploaded or saved.</p>
      </div></div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setSrc(f); }} />
      {src && <ScanDialog source={src} onClose={() => setSrc(null)} />}
    </section>
  );
}
