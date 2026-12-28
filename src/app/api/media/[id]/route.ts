import { q } from "@/lib/db";
import { Problem, route } from "@/lib/http";

export const GET = route("anyone", async ({ params }) => {
  const [m] = await q<{ type: string; data: Uint8Array<ArrayBuffer> }>("select type,data from media where id=$1", [params.id]);
  if (!m) throw new Problem("Not found.", 404);
  return new Response(new Blob([m.data]), { headers: { "Content-Type": m.type, "Cache-Control": "public, max-age=31536000, immutable" } });
});
