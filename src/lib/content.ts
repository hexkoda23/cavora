import { z } from "zod";

/** Everything on the landing page that the admin can change. */
const line = (n: number) => z.string().trim().max(n);
const must = (n: number, what: string) => line(n).min(1, `${what} cannot be empty.`);
const image = z.string().regex(/^\/(brand\/[\w-]+\.jpg|api\/media\/[\w-]{36})$/, "Choose an image.");
export const SECTION_IDS = ["story", "scan", "design", "menu", "days", "about", "infill", "reviews", "care"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const siteSchema = z.object({
  announce: z.object({ on: z.boolean(), text: line(140), link: line(200).refine((s) => s === "" || /^(\/(?![/\\])|https:\/\/|#)/.test(s), "Links start with / or https://") }),
  hero: z.object({ title: must(80, "The main headline"), text: line(300), button: must(40, "The main button"), button2: line(40), image }),
  ribbon: z.array(must(50, "A ribbon phrase")).max(12),
  sections: z.array(z.object({ id: z.enum(SECTION_IDS), on: z.boolean() })).length(SECTION_IDS.length).refine((a) => new Set(a.map((s) => s.id)).size === a.length, "Each section can appear once."),
  story: z.object({ words: z.array(must(24, "A scene word")).length(4), lines: z.array(line(90)).length(4), end: line(40) }),
  scan: z.object({ title: must(80, "A heading"), text: line(300), button: must(40, "The scan button") }),
  design: z.object({ title: must(80, "A heading"), text: line(300) }),
  menu: z.object({ title: must(80, "A heading") }),
  days: z.object({ title: must(80, "A heading"), text: line(300) }),
  about: z.object({ title: must(100, "A heading"), text: line(500), values: z.array(must(30, "A value")).max(8), image }),
  infill: z.object({ title: must(80, "A heading"), text: line(300) }),
  care: z.object({
    title: must(80, "A heading"), tips: z.array(z.object({ t: must(50, "A tip title"), d: must(250, "A tip") })).max(10),
    faqTitle: must(80, "A heading"), faqs: z.array(z.object({ q: must(140, "A question"), a: must(700, "An answer") })).max(16),
  }),
  close: z.object({ title: must(80, "A heading"), text: line(200), returnTitle: must(80, "A heading"), returnText: line(200), button: must(40, "The button"), image }),
  offer: z.object({ on: z.boolean(), title: must(80, "The popup title"), text: line(240), button: must(40, "The popup button"), done: must(80, "The thank you title"), seconds: z.number().int().min(0).max(120), image }),
  search: z.object({ title: must(70, "The page title"), description: line(200) }),
});
export type Site = z.infer<typeof siteSchema>;

export const SITE: Site = {
  announce: { on: false, text: "New clients get {discount}% off their first visit", link: "/book" },
  hero: { title: "Soft beauty,\nbold\nconfidence.", text: "Lash extensions, shaped to your eyes. Design your set, pick a time, and we will remind you when it is close.", button: "Book a visit", button2: "Design your lashes", image: "/brand/mascara.jpg" },
  ribbon: ["Classic", "Hybrid", "Wispy", "Volume", "Mega volume", "{discount}% off your first visit", "Soft beauty", "Bold confidence"],
  sections: SECTION_IDS.map((id) => ({ id, on: true })),
  story: { words: ["From bare", "to classic", "to wispy", "to mega"], lines: ["Your own lashes, before anything.", "One for one. Clean and separate.", "Soft fans with long spikes.", "Wide fans, no gaps at all."], end: "Now make it yours" },
  scan: { title: "See them on your own eyes", text: "Look into your camera for a few seconds. We measure your eye shape, suggest a set that suits it, and draw it on you.", button: "Scan my eyes" },
  design: { title: "Try them on before you sit down", text: "Every change shows on the eye. Book when it looks like you, and your artist gets the exact design." },
  menu: { title: "Menu and prices" },
  days: { title: "See which days are free", text: "This calendar follows our diary, so what you see is what you can book. Pick a free day to choose your time." },
  about: { title: "Made to feel soft, intentional and yours", text: "Lashes are all we do. Every visit starts with your eyes and your day, not a template.", values: ["Quality", "Elegance", "Femininity", "Confidence", "Authenticity"], image: "/brand/portrait.jpg" },
  infill: { title: "Know when to come back", text: "Lashes shed as your own ones grow out. Drag through the days to see how a typical set wears." },
  care: {
    title: "Before and after your visit",
    tips: [
      { t: "Come bare", d: "No mascara, no eye cream. Take contact lenses out before you lie down." },
      { t: "First day or two", d: "Keep steam, saunas and long showers off your lashes while the bond settles." },
      { t: "Every day", d: "Wash with an oil-free cleanser and brush through once dry." },
      { t: "Every night", d: "Sleep on your back or side. Never pick or pull, even at a loose one." },
    ],
    faqTitle: "Questions",
    faqs: [
      { q: "Will extensions damage my own lashes?", a: "Not when each one is matched to what your lash can carry and removed properly. Most harm comes from sets that are too heavy, or from pulling them off at home." },
      { q: "I have sensitive eyes. Can I still book?", a: "Tell us in the note when you book and ask for a patch test first. If you have an eye infection or recent eye surgery, speak to your doctor before coming in." },
      { q: "How long does a set last?", a: "Most people come back for an infill every two to three weeks. Left alone, a set usually thins out within about four to six." },
      { q: "Can I move or cancel a booking?", a: "Yes, up to {hours} hours before your visit. Move or cancel it from your account, or use the cancel link in any of our emails." },
      { q: "How does the first visit offer work?", a: "Create an account and {discount}% comes off your first booking by itself. There is no code. It applies once per person." },
    ],
  },
  close: { title: "Your first visit is {discount}% off", text: "It comes off when you book. No code to remember.", returnTitle: "Your chair is waiting", returnText: "Pick a day that suits you.", button: "Book a visit", image: "/brand/cover.jpg" },
  offer: { on: true, title: "{discount}% off\nyour first visit", text: "Leave your email and WhatsApp number and we will keep your offer ready. It comes off by itself when you book.", button: "Unlock {discount}% off", done: "Your {discount}% is waiting", seconds: 6, image: "/brand/eye.jpg" },
  search: { title: "Cavora: lash extensions, made for your eyes", description: "Design your lash set on a live eye, see what it costs, and book your visit." },
};

/** Fills {discount} and {hours} from the booking rules, everywhere they appear. */
export function fill<T>(value: T, s: { newClientPercent: number; changeHours: number }): T {
  if (typeof value === "string") return value.replaceAll("{discount}", String(s.newClientPercent)).replaceAll("{hours}", String(s.changeHours)) as T;
  if (Array.isArray(value)) return value.map((v) => fill(v, s)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, s)])) as T;
  return value;
}
