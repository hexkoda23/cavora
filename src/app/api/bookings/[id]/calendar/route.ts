import { getSettings, type Booking } from "@/lib/booking";
import { q } from "@/lib/db";
import { Problem, route } from "@/lib/http";

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const esc = (s: string) => s.replace(/([\\,;])/g, "\\$1").replace(/\r?\n/g, "\\n");

/** Calendar file with its own alarms, so the phone reminds people even offline. */
export const GET = route("client", async ({ user, params }) => {
  const [b] = await q<Booking>("select * from bookings where id=$1 and ($2 or user_id=$3)", [params.id, user!.role === "studio", user!.id]);
  if (!b) throw new Problem("We could not find that appointment.", 404);
  const { address } = await getSettings();
  const alarm = (t: string, text: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:-${t}`, `DESCRIPTION:${text}`, "END:VALARM"];
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Cavora//Bookings//EN", "BEGIN:VEVENT", `UID:${b.id}@cavora`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(b.starts_at)}`, `DTEND:${stamp(b.ends_at)}`, `SUMMARY:${esc(`${b.service_name} at Cavora`)}`, `DESCRIPTION:${esc(`Reference ${b.ref}. Come with clean, bare lashes.`)}`,
    ...(address ? [`LOCATION:${esc(address)}`] : []), ...alarm("P1D", "Cavora tomorrow"), ...alarm("PT2H", "Cavora in two hours"), "END:VEVENT", "END:VCALENDAR", ""];
  return new Response(lines.join("\r\n"), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="cavora-${b.ref}.ics"` } });
});
