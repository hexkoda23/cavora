import type { Design } from "./lash";

export type Service = {
  id: string;
  category: "lashes" | "brows" | "makeup";
  name: string;
  blurb: string;
  price: number;
  minutes: number;
  /** Which drawn lash set represents this service, if any. */
  style: Design["style"] | null;
  /** Lash sets start the infill clock when completed. */
  refill: boolean;
  active: boolean;
  sort: number;
};

/** One line of a visit, kept as it was on the day it was booked. */
export type Item = { id: string; name: string; price: number; minutes: number };
/** Two lash sets cannot be worn at once. Everything else can share a visit. */
export const clash = (a: Pick<Service, "style">, b: Pick<Service, "style">) => !!a.style && !!b.style;
export const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
export const MAX_SERVICES = 8;

/** Starting menu. Prices are editable from the studio, under Menu. */
export const SERVICES: Service[] = [
  { id: "classic", category: "lashes", name: "Classic set", blurb: "One extension on each natural lash. Looks like good mascara, without the mascara.", price: 20000, minutes: 90, style: "classic", refill: true, active: true, sort: 1 },
  { id: "hybrid", category: "lashes", name: "Hybrid set", blurb: "Single lashes mixed with light fans. Texture up close, fullness from across the room.", price: 28000, minutes: 120, style: "hybrid", refill: true, active: true, sort: 2 },
  { id: "wispy", category: "lashes", name: "Wispy set", blurb: "Soft fans with longer spikes between them for a feathery, uneven edge.", price: 32000, minutes: 135, style: "wispy", refill: true, active: true, sort: 3 },
  { id: "volume", category: "lashes", name: "Volume set", blurb: "Handmade fans of fine lashes. Dense and dark, still light to wear.", price: 35000, minutes: 150, style: "volume", refill: true, active: true, sort: 4 },
  { id: "mega", category: "lashes", name: "Mega volume set", blurb: "The fullest line we make. Wide fans, no gaps, no liner needed.", price: 45000, minutes: 180, style: "mega", refill: true, active: true, sort: 5 },
  { id: "infill", category: "lashes", name: "Infill", blurb: "Replaces what has shed since your last set. Best two to three weeks after it.", price: 15000, minutes: 75, style: "hybrid", refill: true, active: true, sort: 6 },
  { id: "removal", category: "lashes", name: "Lash removal", blurb: "Extensions dissolved and lifted off gently, then a clean and brush through.", price: 8000, minutes: 30, style: null, refill: false, active: true, sort: 7 },
  { id: "brow-lamination", category: "brows", name: "Brow lamination", blurb: "Hairs lifted, set and brushed into a fuller shape.", price: 18000, minutes: 60, style: null, refill: false, active: true, sort: 8 },
  { id: "brow-shape", category: "brows", name: "Brow shape and tint", blurb: "Mapped to your face, tidied, then tinted to match your hair.", price: 10000, minutes: 45, style: null, refill: false, active: true, sort: 9 },
  { id: "soft-glam", category: "makeup", name: "Soft glam makeup", blurb: "Skin that still looks like skin, with the eyes doing the talking.", price: 35000, minutes: 90, style: null, refill: false, active: true, sort: 10 },
];

export type Settings = {
  /** Sunday to Saturday. null means closed. */
  hours: ([string, string] | null)[];
  chairs: number;
  bufferMinutes: number;
  leadHours: number;
  changeHours: number;
  horizonDays: number;
  refillDays: number;
  newClientPercent: number;
  phone: string;
  whatsapp: string;
  instagram: string;
  email: string;
  address: string;
};

export const SETTINGS: Settings = {
  hours: [["12:00", "18:00"], null, ["09:00", "18:00"], ["09:00", "18:00"], ["09:00", "18:00"], ["09:00", "19:00"], ["09:00", "19:00"]],
  chairs: 1,
  bufferMinutes: 15,
  leadHours: 2,
  changeHours: 12,
  horizonDays: 60,
  refillDays: 18,
  newClientPercent: 5,
  phone: "",
  whatsapp: "",
  instagram: "",
  email: "",
  address: "",
};
