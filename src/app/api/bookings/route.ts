import { after } from "next/server";
import { z } from "zod";
import { createBooking } from "@/lib/booking";
import { Problem, body, designSchema, route } from "@/lib/http";
import { onBooked } from "@/lib/notify";

export const POST = route("client", async ({ req, user }) => {
  if (user!.role === "studio") throw new Problem("You are signed in as the studio. Use a client account to book, or block the time in the diary.");
  const d = await body(req, z.object({
    serviceIds: z.array(z.string().min(1).max(60)).min(1, "Choose at least one service.").max(20), start: z.iso.datetime(), design: designSchema.nullable().default(null), note: z.string().trim().max(500).default(""),
  }));
  const b = await createBooking(user!, d);
  after(() => onBooked(b));
  return { id: b.id };
});
