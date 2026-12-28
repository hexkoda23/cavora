import { after } from "next/server";
import { z } from "zod";
import { getSettings } from "@/lib/booking";
import { id, q } from "@/lib/db";
import { Problem, body, route } from "@/lib/http";
import { runReminders } from "@/lib/notify";
import { at } from "@/lib/time";
import { siteSchema } from "@/lib/content";
import { discard, getDraft, publish, saveDraft } from "@/lib/site-store";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hours = z.tuple([time, time]).refine(([a, b]) => a < b, "Closing time must be after opening time.");
const text = (n: number) => z.string().trim().max(n);

/** What the open diary asks for every 30 seconds. */
export const GET = route("studio", async ({ params }) => {
  if (params.action === "settings") return getSettings();
  if (params.action !== "pulse") throw new Problem("Not found.", 404);
  after(runReminders);
  const [next] = await q(
    `select b.id,b.service_name,b.starts_at,b.ends_at,u.name,u.phone from bookings b join users u on u.id=b.user_id
     where b.status='booked' and b.starts_at > now() - interval '15 minutes' order by b.starts_at limit 1`);
  const [v] = await q("select count(*)::int as n, max(created_at) as latest from bookings");
  return { next: next ?? null, version: `${v.n}:${v.latest ? +(v.latest as Date) : 0}` };
});

export const POST = route("studio", async ({ req, params }) => {
  switch (params.action) {
    case "status": {
      const d = await body(req, z.object({ id: z.string(), status: z.enum(["booked", "completed", "no_show"]) }));
      const r = await q("update bookings set status=$2 where id=$1 and status <> 'cancelled' and starts_at < now() + interval '12 hours' returning id", [d.id, d.status]);
      if (!r.length) throw new Problem("You can mark a visit once its day has come.");
      return;
    }
    case "service": {
      const d = await body(req, z.object({ id: z.string(), name: text(60).min(2), blurb: text(200), price: z.number().int().min(0).max(5_000_000), minutes: z.number().int().min(15).max(480), active: z.boolean() }));
      await q("update services set name=$2, blurb=$3, price=$4, minutes=$5, active=$6 where id=$1", [d.id, d.name, d.blurb, d.price, d.minutes, d.active]);
      return;
    }
    case "service-new": {
      const d = await body(req, z.object({ name: text(60).min(2, "Give the service a name."), category: z.enum(["lashes", "brows", "makeup"]), price: z.number().int().min(0).max(5_000_000), minutes: z.number().int().min(15).max(480), blurb: text(200) }));
      await q("insert into services (id,category,name,blurb,price,minutes,sort,refill,active) values ($1,$2,$3,$4,$5,$6,(select coalesce(max(sort),0)+1 from services),false,true)", [id(), d.category, d.name, d.blurb, d.price, d.minutes]);
      return;
    }
    case "site":
      await saveDraft((await body(req, z.object({ site: siteSchema }))).site);
      return;
    case "publish":
      await publish((await body(req, z.object({ site: siteSchema }))).site);
      return;
    case "discard":
      await discard();
      return { site: (await getDraft()).site };
    case "upload": {
      const { data } = await body(req, z.object({ data: z.string().max(4_000_000, "That photo is too large.").startsWith("data:image/jpeg;base64,", "Choose a photo.") }));
      const bytes = Buffer.from(data.slice(23), "base64");
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Problem("That file is not a photo we can use.");
      const mid = id();
      await q("insert into media (id,type,data) values ($1,'image/jpeg',$2)", [mid, bytes]);
      return { url: `/api/media/${mid}` };
    }
    case "lead-remove":
      await q("delete from leads where id=$1", [(await body(req, z.object({ id: z.string() }))).id]);
      return;
    case "settings": {
      const d = await body(req, z.object({
        hours: z.array(hours.nullable()).length(7), chairs: z.number().int().min(1).max(20), bufferMinutes: z.number().int().min(0).max(120),
        leadHours: z.number().int().min(0).max(168), changeHours: z.number().int().min(0).max(168), refillDays: z.number().int().min(7).max(60),
        newClientPercent: z.number().int().min(0).max(50), phone: text(30), whatsapp: text(30), instagram: text(60), email: text(120), address: text(200),
      }).partial());
      await q("update settings set value=$1 where key='studio'", [JSON.stringify({ ...(await getSettings()), ...d })]);
      return;
    }
    case "block": {
      const d = await body(req, z.object({ date: z.string().regex(/^\d{4}-\d\d-\d\d$/, "Choose a date."), from: time, to: time, reason: text(100) }).refine((x) => x.from < x.to, "The end must be after the start."));
      const s = at(d.date, d.from), e = at(d.date, d.to);
      const clash = await q("select 1 from bookings where status='booked' and starts_at < $2 and ends_at > $1", [s, e]);
      await q("insert into blocks (id,starts_at,ends_at,reason) values ($1,$2,$3,$4)", [id(), s, e, d.reason]);
      return { ok: true, clash: clash.length };
    }
    case "unblock":
      await q("delete from blocks where id=$1", [(await body(req, z.object({ id: z.string() }))).id]);
      return;
    case "review": {
      const d = await body(req, z.object({ id: z.string(), published: z.boolean() }));
      await q("update reviews set published=$2 where id=$1", [d.id, d.published]);
      return;
    }
  }
  throw new Problem("Not found.", 404);
});
