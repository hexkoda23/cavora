import { timingSafeEqual } from "node:crypto";
import { sha } from "@/lib/auth";
import { Problem, route } from "@/lib/http";
import { runReminders } from "@/lib/notify";

export const GET = route("anyone", async ({ req }) => {
  const secret = process.env.CRON_SECRET, given = req.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(Buffer.from(sha(given)), Buffer.from(sha(`Bearer ${secret}`)))) throw new Problem("Not allowed.", 401);
  return { sent: await runReminders() };
});
