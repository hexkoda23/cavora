import { after } from "next/server";
import { z } from "zod";
import { isNewClient } from "@/lib/booking";
import { q } from "@/lib/db";
import { body, designSchema, phoneSchema, route } from "@/lib/http";
import { runReminders } from "@/lib/notify";

export const GET = route("anyone", async ({ user }) => {
  if (!user) return { user: null };
  after(runReminders);
  const notes = await q("select id,kind,title,body,read_at,created_at from notifications where user_id=$1 order by created_at desc limit 20", [user.id]);
  return { user: { name: user.name, email: user.email, phone: user.phone, role: user.role, design: user.design }, isNew: await isNewClient(user), notes };
});
export const PATCH = route("client", async ({ req, user }) => {
  const d = await body(req, z.object({
    name: z.string().trim().min(2, "Tell us your name.").max(80).optional(), phone: phoneSchema.optional(), care_notes: z.string().trim().max(500).optional(),
    email_reminders: z.boolean().optional(), design: designSchema.optional(), readNotes: z.literal(true).optional(),
  }));
  if (d.readNotes) await q("update notifications set read_at=now() where user_id=$1 and read_at is null", [user!.id]);
  await q("update users set name=coalesce($2,name), phone=coalesce($3,phone), care_notes=coalesce($4,care_notes), email_reminders=coalesce($5,email_reminders), design=coalesce($6,design) where id=$1",
    [user!.id, d.name ?? null, d.phone ?? null, d.care_notes ?? null, d.email_reminders ?? null, d.design ? JSON.stringify(d.design) : null]);
});
