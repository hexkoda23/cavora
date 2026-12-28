import { after } from "next/server";
import { z } from "zod";
import { cancelBooking, moveBooking } from "@/lib/booking";
import { body, route } from "@/lib/http";
import { onChanged } from "@/lib/notify";

export const PATCH = route("client", async ({ req, user, params }) => {
  const d = await body(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("cancel") }),
    z.object({ action: z.literal("move"), start: z.iso.datetime() }),
  ]));
  const b = d.action === "cancel" ? await cancelBooking(params.id, user!) : await moveBooking(params.id, user!, d.start);
  after(() => onChanged(b, d.action === "cancel" ? "cancelled" : "moved", user!.role === "studio"));
});
