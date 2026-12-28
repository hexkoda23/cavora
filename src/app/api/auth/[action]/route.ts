import { z } from "zod";
import { DUMMY_HASH, allow, checkPassword, endSession, sha, startSession, token } from "@/lib/auth";
import { hashPassword, id, q } from "@/lib/db";
import { Problem, body, ip, phoneSchema, route } from "@/lib/http";
import { emailReady, sendEmail } from "@/lib/notify";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
const password = z.string().min(8, "Use at least 8 characters for your password.").max(200);
const signup = z.object({ name: z.string().trim().min(2, "Tell us your name.").max(80), email, phone: phoneSchema, password });
const login = z.object({ email, password: z.string().min(1, "Enter your password.").max(200) });

export const POST = route("anyone", async ({ req, params }) => {
  switch (params.action) {
    case "signup": {
      const d = await body(req, signup);
      if (!(await allow(`signup:${ip(req)}`, 20))) throw new Problem("Too many tries. Please wait 15 minutes.", 429);
      const uid = id();
      const r = await q("insert into users (id,name,email,phone,password_hash) values ($1,$2,$3,$4,$5) on conflict (email) do nothing returning id", [uid, d.name, d.email, d.phone, await hashPassword(d.password)]);
      if (!r.length) throw new Problem("There is already an account with this email. Try signing in.", 409);
      await startSession(uid);
      return { ok: true, role: "client" };
    }
    case "login": {
      const d = await body(req, login);
      if (!(await allow(`login:${d.email}`, 10)) || !(await allow(`login-ip:${ip(req)}`, 60))) throw new Problem("Too many tries. Please wait 15 minutes.", 429);
      const [u] = await q<{ id: string; password_hash: string; role: string }>("select id,password_hash,role from users where email=$1", [d.email]);
      const ok = await checkPassword(d.password, u?.password_hash ?? DUMMY_HASH);
      if (!u || !ok) throw new Problem("That email and password do not match.", 401);
      await q("delete from attempts where key=$1", [`login:${d.email}`]);
      await startSession(u.id);
      return { ok: true, role: u.role };
    }
    case "logout":
      await endSession();
      return;
    case "forgot": {
      const d = await body(req, z.object({ email }));
      if (!emailReady()) throw new Problem("Password emails are not switched on yet. Please contact the studio and we will help you in.", 503);
      if (await allow(`forgot:${d.email}`, 3)) {
        const [u] = await q<{ id: string }>("select id from users where email=$1", [d.email]);
        if (u) {
          const t = token();
          await q("insert into resets (token_hash,user_id,expires_at) values ($1,$2,$3)", [sha(t), u.id, new Date(Date.now() + 36e5)]);
          await sendEmail(d.email, "Choose a new password", "Someone asked to reset the password on your Cavora account. This link works for one hour. If it was not you, ignore this email.", `/reset?token=${t}`, "Choose a new password");
        }
      }
      return;
    }
    case "reset": {
      const d = await body(req, z.object({ token: z.string().min(20), password }));
      const [r] = await q<{ user_id: string }>("delete from resets where token_hash=$1 and expires_at > now() returning user_id", [sha(d.token)]);
      if (!r) throw new Problem("This link has expired. Please ask for a new one.");
      await q("update users set password_hash=$2 where id=$1", [r.user_id, await hashPassword(d.password)]);
      await q("delete from sessions where user_id=$1", [r.user_id]);
      await startSession(r.user_id);
      return;
    }
  }
  throw new Problem("Not found.", 404);
});
