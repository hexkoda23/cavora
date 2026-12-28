import "server-only";
import { cache } from "react";
import { SITE, siteSchema, type Site } from "./content";
import { q } from "./db";

/** Stored content laid over the defaults, so a field added later still has a value. */
function read(v: unknown): Site {
  const merged: Record<string, unknown> = Object.fromEntries(Object.entries(SITE).map(([k, d]) => {
    const got = (v as Record<string, unknown> | undefined)?.[k];
    return [k, got === undefined ? d : Array.isArray(d) || typeof d !== "object" ? got : { ...d, ...(got as object) }];
  }));
  // Sections added in a later version join in their usual place.
  const list = (Array.isArray(merged.sections) ? merged.sections : []) as Site["sections"];
  SITE.sections.forEach((s, i) => { if (!list.some((x) => x.id === s.id)) list.splice(i, 0, s); });
  merged.sections = list;
  const r = siteSchema.safeParse(merged);
  if (!r.success) console.error("Saved page content is not valid, using the defaults:", r.error.issues[0]);
  return r.success ? r.data : SITE;
}
const load = async (key: string) => (await q<{ value: unknown }>("select value from settings where key=$1", [key]))[0]?.value;
export const getSite = cache(async () => read(await load("site")));
export async function getDraft() { const d = await load("site_draft"); return d ? { site: read(d), changed: true } : { site: read(await load("site")), changed: false }; }
const put = (key: string, site: Site) => q("insert into settings (key,value) values ($1,$2) on conflict (key) do update set value=excluded.value", [key, JSON.stringify(site)]);
export const saveDraft = (site: Site) => put("site_draft", site);
export async function publish(site: Site) { await put("site", site); await discard(); }
export const discard = () => q("delete from settings where key='site_draft'");
