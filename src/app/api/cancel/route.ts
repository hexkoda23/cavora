import { after } from "next/server";
import { z } from "zod";
import { cancelByKey, isCancelKey } from "@/lib/booking";
import { body, route } from "@/lib/http";
import { onChanged } from "@/lib/notify";

export const POST = route("anyone", async ({ req }) => {
  const { key } = await body(req, z.object({ key: z.string().refine(isCancelKey, "This link is not complete. Open it again from your email.") }));
  const b = await cancelByKey(key);
  after(() => onChanged(b, "cancelled", false));
});
