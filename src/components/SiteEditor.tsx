"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, message } from "@/lib/client";
import type { SectionId, Site } from "@/lib/content";

const NAMES: Record<SectionId, string> = { story: "Scroll scene", scan: "Eye scan", design: "Lash designer", menu: "Menu and prices", days: "Free days calendar", about: "About Cavora", infill: "Infill clock", reviews: "Reviews", care: "Care and questions" };
type Part = keyof Site | SectionId;

/** Shrinks a photo in the browser, so uploads stay small and quick to load. */
async function shrink(file: File) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("That file is not a picture we can read. Try a JPG or PNG."); });
  const k = Math.min(1, 1900 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.86);
}
function Text({ label, value, onChange, rows, hint }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string }) {
  return <label>{label}{hint && <small>{hint}</small>}{rows ? <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} /> : <input value={value} onChange={(e) => onChange(e.target.value)} />}</label>;
}
function Photo({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const pick = async (f?: File) => { if (!f) return; setBusy(true); setErr(""); try { onChange((await api<{ url: string }>("studio/upload", { data: await shrink(f) })).url); } catch (e) { setErr(message(e)); } setBusy(false); };
  // eslint-disable-next-line @next/next/no-img-element
  return <div className="photo-field"><img src={value} alt="" /><label>{label}<span className="btn small ghost">{busy ? "Uploading" : "Change photo"}</span><input type="file" accept="image/*" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} /></label>{err && <p className="error" role="alert">{err}</p>}</div>;
}
function List<T>({ items, onChange, blank, max, add, children }: { items: T[]; onChange: (v: T[]) => void; blank: T; max: number; add: string; children: (v: T, set: (v: T) => void, i: number) => ReactNode }) {
  return <div className="list">{items.map((v, i) => <div key={i}><div>{children(v, (n) => onChange(items.map((x, j) => (j === i ? n : x))), i)}</div><button type="button" className="link" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove item ${i + 1}`}>Remove</button></div>)}{items.length < max && <button type="button" className="btn small ghost" onClick={() => onChange([...items, blank])}>{add}</button>}</div>;
}

export function SiteEditor({ initial, changed }: { initial: Site; changed: boolean }) {
  const [site, setSite] = useState(initial), [open, setOpen] = useState<Part | null>("hero"), [status, setStatus] = useState<[string, "ok" | "bad" | ""]>([changed ? "You have changes that are not live yet." : "Everything here is live.", ""]), [dirty, setDirty] = useState(changed), [phone, setPhone] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), latest = useRef(site), pending = useRef<Promise<boolean>>(Promise.resolve(true)); latest.current = site;
  const tell = useCallback((data: object) => frame.current?.contentWindow?.postMessage(data, location.origin), []);
  const send = useCallback(() => (pending.current = pending.current.then(async () => {
    try { await api("studio/site", { site: latest.current }); tell({ cavora: "refresh" }); setStatus(["Saved as a draft. Visitors still see the old version.", ""]); return true; } catch (e) { setStatus([message(e), "bad"]); return false; }
  })), [tell]);
  const change = (n: Site) => { setSite(n); setDirty(true); setStatus(["Saving", ""]); clearTimeout(timer.current); timer.current = setTimeout(send, 600); };
  const put = <K extends keyof Site>(k: K, v: Partial<Site[K]>) => change({ ...site, [k]: { ...(site[k] as object), ...v } });
  const show = (p: Part) => { const next = open === p ? null : p; setOpen(next); if (next) tell({ cavora: "show", id: next === "announce" || next === "search" ? "hero" : next }); };
  useEffect(() => { const h = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.cavora === "ready" && open) tell({ cavora: "show", id: open }); }; addEventListener("message", h); return () => removeEventListener("message", h); }, [open, tell]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = async () => { clearTimeout(timer.current); if (!(await send())) return; try { await api("studio/publish", { site: latest.current }); setDirty(false); setStatus(["Live. Visitors see this now.", "ok"]); } catch (e) { setStatus([message(e), "bad"]); } };
  const undo = async () => { if (!confirm("Throw away every change since you last published?")) return; clearTimeout(timer.current); await pending.current; try { const r = await api<{ site: Site }>("studio/discard", {}); setSite(r.site); setDirty(false); setStatus(["Back to the live version.", "ok"]); tell({ cavora: "refresh" }); } catch (e) { setStatus([message(e), "bad"]); } };
  const move = (i: number, d: number) => { const a = [...site.sections]; [a[i], a[i + d]] = [a[i + d], a[i]]; change({ ...site, sections: a }); };
  const box = (id: Part, name: string, body: ReactNode, extra?: ReactNode) => <section key={id} className={open === id ? "open" : ""}><div className="bar"><button type="button" onClick={() => show(id)} aria-expanded={open === id}>{name}</button>{extra}</div>{open === id && <div className="form">{body}</div>}</section>;

  const forms: Record<SectionId, ReactNode> = {
    story: <>{site.story.words.map((w, i) => <div className="pair" key={i}><Text label={`Step ${i + 1}`} value={w} onChange={(v) => put("story", { words: site.story.words.map((x, j) => (j === i ? v : x)) })} /><Text label="Small line" value={site.story.lines[i]} onChange={(v) => put("story", { lines: site.story.lines.map((x, j) => (j === i ? v : x)) })} /></div>)}<Text label="Words inside the pupil" value={site.story.end} onChange={(end) => put("story", { end })} /></>,
    scan: <><Text label="Heading" value={site.scan.title} onChange={(title) => put("scan", { title })} /><Text label="Text" rows={3} value={site.scan.text} onChange={(text) => put("scan", { text })} /><Text label="Button" value={site.scan.button} onChange={(button) => put("scan", { button })} /></>,
    design: <><Text label="Heading" value={site.design.title} onChange={(title) => put("design", { title })} /><Text label="Text" rows={3} value={site.design.text} onChange={(text) => put("design", { text })} /></>,
    menu: <><Text label="Heading" value={site.menu.title} onChange={(title) => put("menu", { title })} /><p className="quiet">Services and prices are in the Menu tab.</p></>,
    days: <><Text label="Heading" value={site.days.title} onChange={(title) => put("days", { title })} /><Text label="Text" rows={3} value={site.days.text} onChange={(text) => put("days", { text })} /><p className="quiet">The days fill in by themselves from your diary, your hours and any time you block.</p></>,
    about: <><Text label="Heading" value={site.about.title} onChange={(title) => put("about", { title })} /><Text label="Text" rows={4} value={site.about.text} onChange={(text) => put("about", { text })} /><Photo label="Photo" value={site.about.image} onChange={(image) => put("about", { image })} /><b>Values</b><List items={site.about.values} max={8} blank="New value" add="Add a value" onChange={(values) => put("about", { values })}>{(v, set, i) => <input aria-label={`Value ${i + 1}`} value={v} onChange={(e) => set(e.target.value)} />}</List></>,
    infill: <><Text label="Heading" value={site.infill.title} onChange={(title) => put("infill", { title })} /><Text label="Text" rows={3} value={site.infill.text} onChange={(text) => put("infill", { text })} /></>,
    reviews: <p className="quiet">This section appears once you approve a review in the Reviews tab.</p>,
    care: <><Text label="Care heading" value={site.care.title} onChange={(title) => put("care", { title })} /><List items={site.care.tips} max={10} blank={{ t: "New tip", d: "What to do" }} add="Add a tip" onChange={(tips) => put("care", { tips })}>{(v, set) => <><Text label="When" value={v.t} onChange={(t) => set({ ...v, t })} /><Text label="What to do" rows={2} value={v.d} onChange={(d) => set({ ...v, d })} /></>}</List><Text label="Questions heading" value={site.care.faqTitle} onChange={(faqTitle) => put("care", { faqTitle })} /><List items={site.care.faqs} max={16} blank={{ q: "New question", a: "Your answer" }} add="Add a question" onChange={(faqs) => put("care", { faqs })}>{(v, set) => <><Text label="Question" value={v.q} onChange={(q) => set({ ...v, q })} /><Text label="Answer" rows={3} value={v.a} onChange={(a) => set({ ...v, a })} /></>}</List></>,
  };
  return (
    <div className="editor">
      <div className="panel">
        <div className="publish"><p className={status[1] === "bad" ? "error" : status[1] === "ok" ? "good" : ""} role="status">{status[0]}</p><div className="row"><button type="button" className="btn small" disabled={!dirty || status[1] === "bad"} onClick={go}>Publish</button>{dirty && <button type="button" className="link" onClick={undo}>Discard changes</button>}</div></div>
        <p className="quiet hint">Type {"{discount}"} anywhere to show your current first visit discount.</p>
        {box("offer", "Welcome offer popup", <><label className="check"><input type="checkbox" checked={site.offer.on} onChange={(e) => put("offer", { on: e.target.checked })} />Show it to new visitors</label><Text label="Title" rows={2} value={site.offer.title} onChange={(title) => put("offer", { title })} /><Text label="Text" rows={3} value={site.offer.text} onChange={(text) => put("offer", { text })} /><Text label="Button" value={site.offer.button} onChange={(button) => put("offer", { button })} /><Text label="Title after they join" value={site.offer.done} onChange={(done) => put("offer", { done })} /><label>Seconds before it appears<input type="number" min={0} max={120} value={site.offer.seconds} onChange={(e) => put("offer", { seconds: Math.round(+e.target.value) })} /></label><Photo label="Photo" value={site.offer.image} onChange={(image) => put("offer", { image })} /></>)}
        {box("announce", "Announcement bar", <><label className="check"><input type="checkbox" checked={site.announce.on} onChange={(e) => put("announce", { on: e.target.checked })} />Show at the top of every page</label><Text label="Message" value={site.announce.text} onChange={(text) => put("announce", { text })} /><Text label="Link" hint="Optional, such as /book" value={site.announce.link} onChange={(link) => put("announce", { link })} /></>)}
        {box("hero", "Top of the page", <><Text label="Headline" hint="Each line here is a line on the page." rows={3} value={site.hero.title} onChange={(title) => put("hero", { title })} /><Text label="Text" rows={3} value={site.hero.text} onChange={(text) => put("hero", { text })} /><Text label="Main button" value={site.hero.button} onChange={(button) => put("hero", { button })} /><Text label="Second button" value={site.hero.button2} onChange={(button2) => put("hero", { button2 })} /><Photo label="Photo" value={site.hero.image} onChange={(image) => put("hero", { image })} /></>)}
        {box("ribbon", "Moving ribbon", <List items={site.ribbon} max={12} blank="New phrase" add="Add a phrase" onChange={(ribbon) => change({ ...site, ribbon })}>{(v, set, i) => <input aria-label={`Phrase ${i + 1}`} value={v} onChange={(e) => set(e.target.value)} />}</List>)}
        {site.sections.map((s, i) => box(s.id, NAMES[s.id], forms[s.id], <span className="order"><button type="button" className="round" disabled={!i} onClick={() => move(i, -1)} aria-label={`Move ${NAMES[s.id]} up`}>↑</button><button type="button" className="round" disabled={i === site.sections.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${NAMES[s.id]} down`}>↓</button><input type="checkbox" checked={s.on} aria-label={`Show ${NAMES[s.id]}`} onChange={(e) => change({ ...site, sections: site.sections.map((x) => (x.id === s.id ? { ...x, on: e.target.checked } : x)) })} /></span>))}
        {box("close", "Closing banner", <><Text label="Title for new visitors" value={site.close.title} onChange={(title) => put("close", { title })} /><Text label="Text for new visitors" value={site.close.text} onChange={(text) => put("close", { text })} /><Text label="Title for returning clients" value={site.close.returnTitle} onChange={(returnTitle) => put("close", { returnTitle })} /><Text label="Text for returning clients" value={site.close.returnText} onChange={(returnText) => put("close", { returnText })} /><Text label="Button" value={site.close.button} onChange={(button) => put("close", { button })} /><Photo label="Photo" value={site.close.image} onChange={(image) => put("close", { image })} /></>)}
        {box("search", "Google and link previews", <><Text label="Page title" value={site.search.title} onChange={(title) => put("search", { title })} /><Text label="Description" rows={3} value={site.search.description} onChange={(description) => put("search", { description })} /></>)}
      </div>
      <div className={`view ${phone ? "small" : ""}`}><div className="tabs" role="group" aria-label="Preview size"><button type="button" aria-pressed={!phone} onClick={() => setPhone(false)}>Computer</button><button type="button" aria-pressed={phone} onClick={() => setPhone(true)}>Phone</button><a href="/?preview=1" target="_blank">Open full size</a></div><div className="glass"><iframe ref={frame} src="/?preview=1" title="Preview of your website" /></div></div>
    </div>
  );
}
