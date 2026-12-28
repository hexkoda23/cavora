import { z } from "zod";
import { availability } from "@/lib/booking";
import { route } from "@/lib/http";
import { dayKey } from "@/lib/time";

export const GET = route("anyone", async ({ req }) => {
  const p = z.object({
    services: z.string().max(600).default("").transform((s) => s.split(",").filter(Boolean)), from: z.string().regex(/^\d{4}-\d\d-\d\d$/), days: z.coerce.number().int().min(1).max(42), except: z.string().max(60).optional(),
  }).parse(Object.fromEntries(req.nextUrl.searchParams));
  const today = dayKey(Date.now());
  return { days: await availability(p.services, p.from < today ? today : p.from, p.days, p.except) };
});
