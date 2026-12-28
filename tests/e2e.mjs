// Drives the running site through its API. Usage: node --env-file=.env.local tests/e2e.mjs [url]
// Use a throwaway database (see README), because it leaves test clients behind.
import assert from "node:assert/strict";
import { mailbox } from "./mailbox.mjs";
const base = process.argv[2] ?? "http://localhost:4144", run = Date.now().toString(36);
if (!/localhost|127\.0\.0\.1/.test(base)) throw new Error("Run this against a local copy, not the live site.");
class Person {
  cookie = "";
  async call(path, data, method = data === undefined ? "GET" : "POST", headers = {}) {
    const r = await fetch(`${base}/api/${path}`, { method, headers: { cookie: this.cookie, ...(data === undefined ? {} : { "content-type": "application/json" }), ...headers }, body: data === undefined ? undefined : JSON.stringify(data) });
    const set = r.headers.getSetCookie().find((c) => c.startsWith("cavora_session")); if (set) this.cookie = set.split(";")[0];
    const text = await r.text(); let json; try { json = JSON.parse(text); } catch {}
    return { status: r.status, json, text };
  }
  page(path) { return fetch(base + path, { headers: { cookie: this.cookie }, redirect: "manual" }); }
}
const post = mailbox(), letters = async (to, match, ms = 6000) => { const by = Date.now() + ms; for (;;) { const hit = post.mail.filter((m) => m.to === to && match.test(m.subject)); if (hit.length || Date.now() > by) return hit; await new Promise((r) => setTimeout(r, 100)); } };
let n = 0; const ok = (name) => console.log(`  ok ${++n} ${name}`);
const phone = () => "080" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const join = async (name, ph = phone()) => { const p = new Person(); const r = await p.call("auth/signup", { name, email: `${name.toLowerCase()}-${run}@example.test`, phone: ph, password: "test-password-1" }); assert.equal(r.status, 200, r.text); return p; };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const slots = async (p, svc) => (await p.call(`availability?services=${svc}&from=${today}&days=28`)).json.days.flatMap((d) => d.slots);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const made = [];
const book = async (p, serviceId, start, extra = {}) => { const r = await p.call("bookings", { serviceIds: [serviceId].flat(), start, ...extra }); if (r.json?.id) made.push(r.json.id); return r; };
const studio = new Person();
// Two more lash services for the visit with three, since only one set can be worn at a time.
const extra = async (...list) => { for (const [name, price, minutes] of list) assert.equal((await studio.call("studio/service-new", { name, price, minutes, blurb: "" })).status, 200); const html = (await (await new Person().page("/book")).text()).replace(/"\]\)<\/script><script[^>]*>self\.__next_f\.push\(\[1,"/g, ""); return list.map(([name]) => html.match(new RegExp(`\\\\"id\\\\":\\\\"([\\w-]+)\\\\",[^{}]*?\\\\"name\\\\":\\\\"${name}\\\\"`))[1]); };
let original;
try {
  assert.equal((await studio.call("auth/login", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })).json.role, "studio"); ok("studio signs in");
  const guest = new Person();
  assert.equal((await guest.call("bookings", { serviceIds: ["classic"], start: new Date().toISOString() })).status, 401); ok("booking needs an account");
  assert.equal((await guest.call("studio/pulse")).status, 401);
  const ada = await join("Ada"), bisi = await join("Bisi");
  assert.equal((await ada.call("studio/pulse")).status, 403);
  assert.equal((await ada.call("studio/settings", { newClientPercent: 50 })).status, 403); ok("clients cannot reach studio tools");
  assert.equal((await ada.call("me", { name: "Hacked" }, "PATCH", { origin: "https://evil.example" })).status, 403); ok("requests from other sites are refused");
  assert.equal((await new Person().call("auth/signup", { name: "Ada", email: `ada-${run}@example.test`, phone: phone(), password: "test-password-1" })).status, 409); ok("one account per email");
  assert.equal((await new Person().call("auth/login", { email: `ada-${run}@example.test`, password: "wrong" })).status, 401); ok("wrong password is refused");

  const free = await slots(ada, "classic"); assert.ok(free.length > 20);
  const start = free[20];
  const race = await Promise.all([book(ada, "classic", start, { design: { style: "classic", map: "cat", curl: "D", length: 12 }, note: "Sensitive eyes" }), book(bisi, "classic", start)]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]); ok("two people, one slot: only one gets it");
  const [win, lose] = race[0].status === 200 ? [ada, bisi] : [bisi, ada], wid = race.find((r) => r.status === 200).json.id;
  const html = await (await win.page(`/booked/${wid}`)).text();
  assert.match(html, /₦(<!-- -->)?1,000/); assert.match(html, /₦(<!-- -->)?19,000/); ok("first visit takes 5% off: 20,000 becomes 19,000");
  assert.equal((await lose.page(`/booked/${wid}`)).status, 404);
  assert.equal((await lose.call(`bookings/${wid}`, { action: "cancel" }, "PATCH")).status, 404);
  assert.equal((await lose.call(`bookings/${wid}/calendar`)).status, 404); ok("nobody can see or change someone else's visit");

  const after1 = await slots(win, "classic"), t = +new Date(start);
  assert.ok(!after1.some((s) => +new Date(s) < t + 105 * 6e4 && +new Date(s) > t - 105 * 6e4)); ok("overlapping times and the clean-up gap disappear");
  assert.equal((await book(lose, "classic", new Date(t + 7 * 6e4).toISOString())).status, 409);
  assert.equal((await book(lose, "classic", new Date(Date.now() - 864e5).toISOString())).status, 409); ok("odd and past times are refused");
  assert.equal((await win.call("me")).json.isNew, false);
  const second = await book(win, "infill", (await slots(win, "infill")).at(-1)); assert.equal(second.status, 200);
  assert.doesNotMatch(await (await win.page(`/booked/${second.json.id}`)).text(), /first visit offer took/); ok("the offer applies once only");
  const shared = phone(), c1 = await join("Chi", shared), c2 = await join("Chichi", "+234" + shared.slice(1));
  assert.equal((await book(c1, "classic", (await slots(c1, "classic")).at(-1))).status, 200);
  assert.equal((await c2.call("me")).json.isNew, false); ok("a second account on the same phone gets no new offer");

  const to = (await slots(win, "classic")).at(-12);
  assert.equal((await win.call(`bookings/${wid}`, { action: "move", start: to }, "PATCH")).status, 200);
  assert.ok((await slots(win, "classic")).includes(start)); ok("moving a visit frees the old time");
  const ics = await win.call(`bookings/${wid}/calendar`);
  assert.match(ics.text, /TRIGGER:-P1D/); assert.match(ics.text, /TRIGGER:-PT2H/); ok("calendar file carries two alarms");
  await wait(400);
  const notes = (await win.call("me")).json.notes; assert.ok(notes.some((x) => x.kind === "booked") && notes.some((x) => x.kind === "moved")); ok("client is told about booking and change");
  assert.ok((await studio.call("me")).json.notes.some((x) => x.kind === "studio_booked")); ok("studio is told about new bookings");

  const many = await join("Dayo"), extras = await extra(["Test lower lashes", 10000, 45], ["Test lash bath", 35000, 90]), trio = [extras[1], "hybrid", extras[0]], long = await slots(many, trio.join(",")), at3 = long[4], t3 = +new Date(at3);
  assert.equal((await book(many, ["classic", "volume"], at3)).status, 400); assert.equal((await book(many, [], at3)).status, 400); assert.equal((await book(many, ["hybrid", "nope"], at3)).status, 404);
  const visit = await book(many, trio, at3, { design: { style: "hybrid", map: "cat", curl: "C", length: 11 } }); assert.equal(visit.status, 200, visit.text);
  const bill = (await (await many.page(`/booked/${visit.json.id}`)).text()).replaceAll("<!-- -->", "");
  assert.ok(bill.includes("Hybrid set, Test lower lashes and Test lash bath") && bill.includes("₦3,650") && bill.includes("₦69,350")); ok("three services share one visit, one total and one discount");
  // 120 + 45 + 90 minutes, plus 15 to clean up.
  const left3 = (await slots(many, "removal")).map((s) => +new Date(s)); assert.ok(!left3.some((s) => s > t3 - 45 * 6e4 && s < t3 + 270 * 6e4)); ok("the whole visit is held, not just the first service");
  const room = (await many.call(`availability?except=${visit.json.id}&from=${today}&days=28`)).json.days.flatMap((d) => d.slots); assert.deepEqual(room.slice(-20), long.slice(-20));
  assert.equal((await many.call(`bookings/${visit.json.id}`, { action: "move", start: room.at(-1) }, "PATCH")).status, 200);
  const day3 = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(room.at(-1))); assert.ok((await (await studio.page(`/admin?date=${day3}`)).text()).includes("Test lower lashes 45 min")); ok("moving keeps the full length, and the diary lists each service");

  // Emails, the cancel link and the free days calendar.
  const efe = await join("Efe"), efeMail = `efe-${run}@example.test`, efeAt = (await slots(efe, "volume")).at(-1), trip = await book(efe, "volume", efeAt); assert.equal(trip.status, 200, trip.text);
  const [hello] = await letters(efeMail, /is booked/); assert.ok(hello, "No email arrived. Start the site with SMTP_URL and EMAIL_FROM, as in the README.");
  assert.match(hello.text, /\d+ days to go/); assert.match(hello.text, /Volume set/); ok("booking emails the client, with the days left");
  const [alert] = await letters(process.env.ADMIN_EMAIL.toLowerCase(), /New booking: Efe/); assert.ok(alert?.text.includes(efeMail) && !alert.text.includes("/cancel/")); ok("booking emails the studio too, without the cancel link");
  const key = /\/cancel\/([\w-]{32})/.exec(hello.text)?.[1]; assert.ok(key);
  const look = await guest.page(`/cancel/${key}`), ask = await look.text(); assert.equal(look.status, 200); assert.ok(ask.includes("Yes, cancel it")); assert.ok(!(await slots(guest, "volume")).includes(efeAt)); ok("opening the cancel link does not cancel by itself");
  for (const bad of ["x".repeat(32), "nope", ""]) assert.ok([400, 404].includes((await guest.call("cancel", { key: bad })).status)); assert.equal((await guest.call("cancel", { key }, "POST", { origin: "https://evil.example" })).status, 403);
  assert.ok((await (await guest.page(`/cancel/${"x".repeat(32)}`)).text()).includes("This link does not work")); ok("wrong cancel links are refused");
  assert.equal((await guest.call("cancel", { key })).status, 200); assert.ok((await slots(guest, "volume")).includes(efeAt)); assert.equal((await guest.call("cancel", { key })).status, 400);
  assert.ok((await letters(efeMail, /is cancelled/)).length && (await letters(process.env.ADMIN_EMAIL.toLowerCase(), /Efe cancelled/)).length); assert.ok((await (await guest.page(`/cancel/${key}`)).text()).includes("This visit is cancelled")); ok("the link cancels without signing in, frees the time and tells both sides");
  const diary = (await guest.call(`availability?services=classic&from=${today}&days=28`)).json.days, clear = diary.filter((d) => d.slots.length).at(-1).date;
  assert.equal((await studio.call("studio/block", { date: clear, from: "00:00", to: "23:59", reason: "Test" })).status, 200);
  assert.equal((await guest.call(`availability?services=classic&from=${clear}&days=1`)).json.days[0].slots.length, 0); assert.ok((await (await guest.page("/")).text()).includes('id="days"')); ok("visitors see the free days, and blocked ones close by themselves");

  // Open the studio around the clock for a moment, to place a visit just ahead of now.
  const settings = { hours: Array(7).fill(["00:00", "23:59"]), leadHours: 0, bufferMinutes: 0, chairs: 5 };
  const { horizonDays, ...now } = (await studio.call("studio/settings")).json; original = now;
  assert.equal((await studio.call("studio/settings", settings)).status, 200);
  const soon = (await slots(lose, "removal"))[0], left = (+new Date(soon) - Date.now()) / 6e4;
  const near = await book(lose, "removal", soon); assert.equal(near.status, 200, near.text);
  const cron = () => studio.call("cron/reminders", undefined, "GET", { authorization: `Bearer ${process.env.CRON_SECRET}` });
  assert.equal((await studio.call("cron/reminders")).status, 401);
  const first = await cron(); assert.ok(first.json.sent >= (left <= 30 ? 2 : 1), first.text); assert.equal((await cron()).json.sent, 0); ok(`reminder goes out once (visit in ${Math.round(left)} min)`);
  assert.ok((await lose.call("me")).json.notes.some((x) => x.kind === "soon"));
  if (left <= 30) assert.ok((await studio.call("me")).json.notes.some((x) => x.kind === "studio_next")); ok("client and studio both see it");
  assert.equal((await studio.call("studio/pulse")).json.next.id, near.json.id); ok("studio dashboard shows who is next");
  assert.match((await lose.call(`bookings/${near.json.id}`, { action: "cancel" }, "PATCH")).json.error, /Changes close/); assert.ok((await letters(`${lose === ada ? "ada" : "bisi"}-${run}@example.test`, /is today at/)).every((m) => !m.text.includes("/cancel/"))); ok("late changes are stopped");
  assert.equal((await lose.call("reviews", { bookingId: near.json.id, rating: 5, body: "Lovely visit" })).status, 400);
  assert.equal((await studio.call("studio/status", { id: near.json.id, status: "completed" })).status, 200);
  assert.equal((await lose.call("reviews", { bookingId: near.json.id, rating: 5, body: "Lovely visit" })).status, 200);
  assert.doesNotMatch(await (await guest.page("/")).text(), /Lovely visit/); ok("reviews need a finished visit and studio approval");
  for (const p of ["/account", "/book"]) assert.equal((await win.page(p)).status, 200);
  for (const p of ["", "?tab=clients", "?tab=website", "?tab=offer", "?tab=menu", "?tab=reviews", "?tab=settings"]) assert.equal((await studio.page(`/admin${p}`)).status, 200);
  assert.equal((await win.page("/admin")).status, 307); ok("every page loads, studio stays private");
  const live = async (who = guest, path = "/") => (await who.page(path)).text();
  const settingsPage = await (await studio.call("studio/discard", {})).json.site, edited = structuredClone(settingsPage);
  edited.hero.title = `Edited ${run}`; edited.sections = edited.sections.map((s) => (s.id === "infill" ? { ...s, on: false } : s)).reverse(); edited.offer.title = "{discount}% for you";
  assert.equal((await win.call("studio/site", { site: edited })).status, 403); assert.equal((await studio.call("studio/site", { site: edited })).status, 200);
  assert.ok(!(await live()).includes(edited.hero.title)); assert.ok(!(await live(guest, "/?preview=1")).includes(edited.hero.title)); assert.ok((await live(studio, "/?preview=1")).includes(edited.hero.title)); ok("drafts show in the admin preview only");
  assert.equal((await studio.call("studio/publish", { site: edited })).status, 200);
  const pub = await live(); assert.ok(pub.includes(edited.hero.title) && pub.includes("5% for you") && !pub.includes('id="infill"') && pub.indexOf('id="care"') < pub.indexOf('id="design"')); ok("publishing changes text, order, visibility and the popup");
  assert.equal((await studio.call("studio/site", { site: { ...edited, hero: { ...edited.hero, image: "https://evil.example/x.jpg" } } })).status, 400); assert.equal((await studio.call("studio/site", { site: { ...edited, announce: { on: true, text: "x", link: "javascript:alert(1)" } } })).status, 400); ok("unsafe links and images are refused");
  const jpg = "data:image/jpeg;base64," + (await import("node:fs")).readFileSync("public/brand/eye.jpg").toString("base64"), up = await studio.call("studio/upload", { data: jpg }); assert.equal(up.status, 200, up.text);
  const img = await fetch(base + up.json.url); assert.equal(img.headers.get("content-type"), "image/jpeg"); assert.equal((await win.call("studio/upload", { data: jpg })).status, 403); assert.equal((await studio.call("studio/upload", { data: "data:text/html;base64,AAAA" })).status, 400); ok("photos upload and load, admin only");
  assert.equal((await studio.call("studio/publish", { site: settingsPage })).status, 200);
  const lp = phone(), email = `lead-${run}@example.com`; for (let i = 0; i < 2; i++) assert.equal((await guest.call("leads", { email, phone: lp })).status, 200);
  assert.equal((await guest.call("leads", { email, phone: "12" })).status, 400); assert.equal((await guest.call("leads", { email: "nope", phone: phone() })).status, 400); assert.equal((await guest.call("leads", { phone: phone() })).status, 400);
  assert.equal((await (await studio.page("/admin?tab=offer")).text()).split(`<b>${email}</b>`).length, 2); ok("offer sign-ups are saved once and listed for the admin");
  await win.call("auth/logout", {}); assert.equal((await win.call("me")).json.user, null); ok("signing out works");
  console.log(`\nAll ${n} checks passed.`);
} finally {
  if (original) await studio.call("studio/settings", original);
  for (const id of made) await studio.call(`bookings/${id}`, { action: "cancel" }, "PATCH");
}
