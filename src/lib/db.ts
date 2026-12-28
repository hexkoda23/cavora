import "server-only";
import { randomBytes, randomUUID, scrypt as scryptCb } from "node:crypto";
import { promisify } from "node:util";
import { SERVICES, SETTINGS } from "./catalog";

export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
type Driver = { q: Query; exec: (sql: string) => Promise<void>; tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T> };

const SCHEMA = `
create table if not exists users (
  id text primary key, name text not null, email text not null unique, phone text not null default '',
  password_hash text not null, role text not null default 'client', care_notes text not null default '',
  design jsonb, email_reminders boolean not null default true, created_at timestamptz not null default now());
create table if not exists sessions (
  token_hash text primary key, user_id text not null references users(id) on delete cascade, expires_at timestamptz not null);
create table if not exists resets (
  token_hash text primary key, user_id text not null references users(id) on delete cascade, expires_at timestamptz not null);
create table if not exists services (
  id text primary key, category text not null, name text not null, blurb text not null, price int not null, minutes int not null,
  style text, refill boolean not null default false, active boolean not null default true, sort int not null default 0);
create table if not exists bookings (
  id text primary key, ref text not null unique, user_id text not null references users(id), service_id text not null references services(id),
  service_name text not null, price int not null, discount int not null default 0, total int not null,
  starts_at timestamptz not null, ends_at timestamptz not null, status text not null default 'booked',
  design jsonb, note text not null default '', created_at timestamptz not null default now());
alter table bookings add column if not exists items jsonb;
alter table bookings add column if not exists cancel_key text;
create unique index if not exists bookings_cancel on bookings (cancel_key);
create index if not exists bookings_starts on bookings (starts_at);
create index if not exists bookings_user on bookings (user_id);
create table if not exists blocks (
  id text primary key, starts_at timestamptz not null, ends_at timestamptz not null, reason text not null default '');
create table if not exists notifications (
  id text primary key, user_id text not null references users(id) on delete cascade, kind text not null, title text not null, body text not null,
  booking_id text, dedupe text not null unique, email_status text not null default 'none', read_at timestamptz, created_at timestamptz not null default now());
create index if not exists notifications_user on notifications (user_id, created_at desc);
create index if not exists notifications_booking on notifications (booking_id);
create table if not exists reviews (
  id text primary key, user_id text not null references users(id) on delete cascade, booking_id text not null unique references bookings(id),
  rating int not null, body text not null, published boolean not null default false, created_at timestamptz not null default now());
create table if not exists leads (id text primary key, phone text not null unique, email text, created_at timestamptz not null default now());
alter table leads add column if not exists email text;
create table if not exists media (id text primary key, type text not null, data bytea not null, created_at timestamptz not null default now());
create table if not exists settings (key text primary key, value jsonb not null);
create table if not exists attempts (key text primary key, count int not null, since timestamptz not null);
`;

const scrypt = promisify(scryptCb) as (pw: string, salt: string, len: number) => Promise<Buffer>;
export async function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await scrypt(pw, salt, 64)).toString("hex")}`;
}

async function open(): Promise<Driver> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 5 });
    return {
      q: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
      exec: async (sql) => void (await pool.query(sql)),
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query("begin");
          const out = await fn(async (sql, params) => (await c.query(sql, params as unknown[])).rows);
          await c.query("commit");
          return out;
        } catch (e) {
          await c.query("rollback").catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
    };
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. Add a Postgres database to this Vercel project.");
  const { mkdirSync } = await import("node:fs");
  const dir = process.env.CAVORA_DATA || ".data/cavora";
  mkdirSync(dir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const lite = await PGlite.create(dir);
  return {
    q: async (sql, params) => (await lite.query(sql, params as unknown[])).rows as never,
    exec: async (sql) => void (await lite.exec(sql)),
    tx: (fn) => lite.transaction((t) => fn(async (sql, params) => (await t.query(sql, params as unknown[])).rows as never)) as never,
  };
}

async function init() {
  const d = await open();
  // One statement batch under a lock, so parallel cold starts cannot collide.
  await d.exec(`begin; select pg_advisory_xact_lock(4144); ${SCHEMA} commit;`);
  await d.tx(async (q) => {
    await q("select pg_advisory_xact_lock(4144)");
    const seeded = await q("select 1 from settings where key='studio'");
    if (!seeded.length) {
      for (const s of SERVICES)
        await q(
          "insert into services (id,category,name,blurb,price,minutes,style,refill,active,sort) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict do nothing",
          [s.id, s.category, s.name, s.blurb, s.price, s.minutes, s.style, s.refill, s.active, s.sort],
        );
      await q("insert into settings (key,value) values ('studio',$1) on conflict do nothing", [JSON.stringify(SETTINGS)]);
    }
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(), pw = process.env.ADMIN_PASSWORD;
    if (email && pw && !(await q("select 1 from users where email=$1", [email])).length)
      await q("insert into users (id,name,email,password_hash,role) values ($1,'Cavora studio',$2,$3,'studio')", [randomUUID(), email, await hashPassword(pw)]);
  });
  return d;
}

const g = globalThis as unknown as { __cavora?: Promise<Driver> };
function driver() {
  if (!g.__cavora) {
    g.__cavora = init();
    g.__cavora.catch(() => { g.__cavora = undefined; });
  }
  return g.__cavora;
}
export const q: Query = async (sql, params) => (await driver()).q(sql, params);
export const tx = async <T>(fn: (q: Query) => Promise<T>) => (await driver()).tx(fn);
export const id = () => randomUUID();
