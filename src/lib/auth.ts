import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { q } from "./db";
import type { Design } from "./lash";

export type User = {
  id: string; name: string; email: string; phone: string; role: "client" | "studio";
  care_notes: string; design: Design | null; email_reminders: boolean; created_at: Date;
};
const COOKIE = "cavora_session", DAYS = 30;
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const token = () => randomBytes(32).toString("base64url");

export function checkPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return new Promise<boolean>((res, rej) =>
    scryptCb(pw, salt, 64, (e, buf) => (e ? rej(e) : res(timingSafeEqual(buf, Buffer.from(hash, "hex"))))));
}
/** Compared against when the email is unknown, so both answers take as long. */
export const DUMMY_HASH = `${"0".repeat(32)}:${"0".repeat(128)}`;

export async function startSession(userId: string) {
  const t = token(), expires = new Date(Date.now() + DAYS * 864e5);
  await q("delete from sessions where expires_at < now()");
  await q("insert into sessions (token_hash,user_id,expires_at) values ($1,$2,$3)", [sha(t), userId, expires]);
  (await cookies()).set(COOKIE, t, { httpOnly: true, sameSite: "lax", secure: process.env.VERCEL === "1", path: "/", expires });
}
export async function endSession() {
  const jar = await cookies(), t = jar.get(COOKIE)?.value;
  if (t) await q("delete from sessions where token_hash=$1", [sha(t)]);
  jar.delete(COOKIE);
}
export const currentUser = cache(async (): Promise<User | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const [u] = await q<User>(
    `select u.id,u.name,u.email,u.phone,u.role,u.care_notes,u.design,u.email_reminders,u.created_at
     from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at > now()`, [sha(t)]);
  return u ?? null;
});

/** Counts tries in a 15 minute window. False once the limit is passed. */
export async function allow(key: string, limit: number) {
  const [r] = await q<{ count: number }>(
    `insert into attempts (key,count,since) values ($1,1,now())
     on conflict (key) do update set
       count = case when attempts.since < now() - interval '15 minutes' then 1 else attempts.count + 1 end,
       since = case when attempts.since < now() - interval '15 minutes' then now() else attempts.since end
     returning count`, [key]);
  return r.count <= limit;
}
