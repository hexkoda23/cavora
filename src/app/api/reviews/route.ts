import { z } from "zod";
import { id, q } from "@/lib/db";
import { Problem, body, route } from "@/lib/http";

export const POST = route("client", async ({ req, user }) => {
  const d = await body(req, z.object({ bookingId: z.string().max(60), rating: z.number().int().min(1).max(5), body: z.string().trim().min(5, "Write a few words about your visit.").max(600) }));
  const [b] = await q("select 1 from bookings where id=$1 and user_id=$2 and status='completed'", [d.bookingId, user!.id]);
  if (!b) throw new Problem("You can review a visit once it is finished.");
  const r = await q("insert into reviews (id,user_id,booking_id,rating,body) values ($1,$2,$3,$4,$5) on conflict (booking_id) do nothing returning id", [id(), user!.id, d.bookingId, d.rating, d.body]);
  if (!r.length) throw new Problem("You have already reviewed this visit.", 409);
});
