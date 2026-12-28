import { z } from "zod";
import { allow } from "@/lib/auth";
import { id, q } from "@/lib/db";
import { Problem, body, ip, phoneSchema, route } from "@/lib/http";

/** Contact details left in the welcome offer. The answer is the same for a repeat, so it reveals nothing. */
export const POST = route("anyone", async ({ req }) => {
  const d = await body(req, z.object({ email: z.string().trim().toLowerCase().max(200).pipe(z.email("Check your email address.")), phone: phoneSchema }));
  if (!(await allow(`lead:${ip(req)}`, 10))) throw new Problem("Too many tries. Please wait 15 minutes.", 429);
  await q("insert into leads (id,phone,email) values ($1,$2,$3) on conflict (phone) do update set email=coalesce(leads.email,excluded.email)", [id(), d.phone, d.email]);
  return;
});
