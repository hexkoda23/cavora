import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUser, type User } from "./auth";

export class Problem extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
type Ctx = { params: Promise<Record<string, string>> };
type Handler = (a: { req: NextRequest; user: User | null; params: Record<string, string> }) => Promise<unknown>;

/** Wraps a route: same-site check, role check, and errors people can read. */
export function route(need: "anyone" | "client" | "studio", fn: Handler) {
  return async (req: NextRequest, ctx: Ctx) => {
    try {
      if (req.method !== "GET") {
        const origin = req.headers.get("origin");
        if (origin && new URL(origin).host !== req.headers.get("host")) throw new Problem("This request came from another site.", 403);
      }
      const user = await currentUser();
      if (need !== "anyone" && !user) throw new Problem("Please sign in first.", 401);
      if (need === "studio" && user?.role !== "studio") throw new Problem("This area is for the studio.", 403);
      const out = await fn({ req, user, params: await ctx.params });
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof Problem) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof z.ZodError) return NextResponse.json({ error: e.issues[0]?.message ?? "Please check the form." }, { status: 400 });
      console.error(e);
      return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
    }
  };
}
export async function body<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.infer<T>> {
  return schema.parse(await req.json().catch(() => ({})));
}
export const ip = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

export const designSchema = z.object({
  style: z.enum(["classic", "hybrid", "wispy", "volume", "mega"]),
  map: z.enum(["natural", "cat", "doll", "squirrel"]),
  curl: z.enum(["C", "CC", "D"]),
  length: z.number().int().min(8).max(15),
});
/** Local 080… numbers and +234… become one form, so the same person matches. */
export const phoneSchema = z.string().trim().transform((s) => s.replace(/[^\d+]/g, "").replace(/^0(?=\d{10}$)/, "+234").replace(/^234/, "+234"))
  .refine((s) => /^\+\d{9,15}$/.test(s), "Enter a phone number we can reach you on, like 0803 123 4567.");
