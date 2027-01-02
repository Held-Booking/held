/**
 * Stage 1 security checks. Uses only local logic and a local Postgres database.
 * Does not call production, Paystack, or Supabase.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  customerMaySeeManageLink,
  manageTokenLooksValid,
  parseHoldCookie,
} from "../src/lib/booking-access.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration034 = join(root, "supabase/migrations/034_slot_holds.sql");

let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    console.log(`ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
}

const bookingA = randomUUID();
const bookingB = randomUUID();
const holdA = randomBytes(18).toString("hex");
const holdB = randomBytes(18).toString("hex");

check("booking id is not a hold cookie", parseHoldCookie(bookingA) === null);
check(
  "payment-style reference is not a hold cookie",
  parseHoldCookie(`held_${bookingA.replace(/-/g, "")}`) === null,
);
check(
  "customer A cannot obtain customer B manage access",
  customerMaySeeManageLink({
    bookingId: bookingB,
    holdToken: holdB,
    customerEmail: "b@example.com",
    holdCookie: parseHoldCookie(`${bookingA}.${holdA}`),
    portalEmail: null,
  }) === false,
);
check(
  "knowing a booking id does not grant manage access",
  customerMaySeeManageLink({
    bookingId: bookingA,
    holdToken: holdA,
    customerEmail: "a@example.com",
    holdCookie: null,
    portalEmail: null,
  }) === false,
);
check(
  "invalid management tokens are rejected",
  manageTokenLooksValid("not-a-token") === false &&
    manageTokenLooksValid(holdA) === false &&
    manageTokenLooksValid("") === false,
);
check(
  "legitimate hold cookie can see its own manage link",
  customerMaySeeManageLink({
    bookingId: bookingA,
    holdToken: holdA,
    customerEmail: "a@example.com",
    holdCookie: parseHoldCookie(`${bookingA}.${holdA}`),
    portalEmail: null,
  }) === true,
);
check(
  "portal session for the same email can see the manage link",
  customerMaySeeManageLink({
    bookingId: bookingA,
    holdToken: holdA,
    customerEmail: "A@example.com",
    holdCookie: null,
    portalEmail: "a@example.com",
  }) === true,
);
check(
  "portal session for another email cannot see the manage link",
  customerMaySeeManageLink({
    bookingId: bookingA,
    holdToken: holdA,
    customerEmail: "a@example.com",
    holdCookie: null,
    portalEmail: "b@example.com",
  }) === false,
);

function psql(sql, db = "held_stage1") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}

function psqlFile(file, db = "held_stage1") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}

function must(sql, db = "held_stage1") {
  const result = psql(sql, db);
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "psql failed");
  }
  return (result.stdout || "").trim();
}

function firstUuid(text) {
  const match = String(text).match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  );
  return match ? match[0] : "";
}

const ready = spawnSync("pg_isready", { encoding: "utf8" });
if (ready.status !== 0) {
  console.error("fail  local Postgres is not running");
  process.exit(1);
}

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage1"], {
  encoding: "utf8",
});
must("create database held_stage1", "postgres");

must(`
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role;
  end if;
end $$;
create extension if not exists btree_gist;
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  manage_token uuid unique default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null,
  hold_until timestamptz,
  hold_token text,
  created_at timestamptz not null default now()
);
create table public.payments (
  stripe_id text unique,
  booking_id uuid not null,
  status text not null
);
`);

const applied = psqlFile(migration034);
check("034_slot_holds.sql applies on a clean local database", applied.status === 0, applied.stderr.trim());
const reapplied = psqlFile(migration034);
check("034_slot_holds.sql can be applied again", reapplied.status === 0, reapplied.stderr.trim());

const constraintDef = must(`
select pg_get_constraintdef(oid)
from pg_constraint
where conname = 'bookings_active_no_overlap';
`);
check(
  "active hold constraint does not use a time-dependent predicate",
  /pending/.test(constraintDef) &&
    /confirmed/.test(constraintDef) &&
    !/hold_until/.test(constraintDef) &&
    !/now\(\)/.test(constraintDef),
  constraintDef,
);

const vendor = randomUUID();
const start = "2027-02-01 10:00:00+00";
const end = "2027-02-01 11:00:00+00";

const first = must(`
insert into bookings (vendor_id, starts_at, ends_at, status, hold_until, hold_token)
values ('${vendor}', '${start}', '${end}', 'pending', now() + interval '45 minutes', '${holdA}')
returning id || ' ' || manage_token;
`);
const [heldId, heldManage] = first.split(" ");

const second = psql(`
insert into bookings (vendor_id, starts_at, ends_at, status, hold_until, hold_token)
values ('${vendor}', '${start}', '${end}', 'pending', now() + interval '45 minutes', '${holdB}');
`);
check(
  "a second live hold cannot take the same slot",
  second.status !== 0 && /bookings_active_no_overlap|exclusion/i.test(second.stderr),
  second.stderr.trim(),
);

must(`update bookings set status = 'cancelled' where id = '${heldId}'`);
const afterRelease = psql(`
insert into bookings (vendor_id, starts_at, ends_at, status, hold_until, hold_token)
values ('${vendor}', '${start}', '${end}', 'pending', now() + interval '45 minutes', '${holdB}')
returning id;
`);
check("released hold no longer blocks a reservation", afterRelease.status === 0, afterRelease.stderr.trim());
const releasedId = firstUuid(afterRelease.stdout);

must(`
update bookings
set hold_until = now() - interval '1 minute'
where id = '${releasedId}';
`);
const afterExpiry = psql(`
insert into bookings (vendor_id, starts_at, ends_at, status, hold_until, hold_token)
values ('${vendor}', '${start}', '${end}', 'pending', now() + interval '45 minutes', '${holdA}')
returning id;
`);
check("expired hold no longer blocks a reservation", afterExpiry.status === 0, afterExpiry.stderr.trim());
const liveId = firstUuid(afterExpiry.stdout);
must(`update bookings set status = 'confirmed', hold_until = null where id = '${liveId}'`);

const againstConfirmed = psql(`
insert into bookings (vendor_id, starts_at, ends_at, status, hold_until)
values ('${vendor}', '${start}', '${end}', 'pending', now() + interval '45 minutes');
`);
check(
  "confirmed booking continues to block a conflicting reservation",
  againstConfirmed.status !== 0,
  againstConfirmed.stderr.trim(),
);

const byBookingId = must(`select count(*) from bookings where manage_token = '${heldId}';`);
check("knowing a booking id does not match a management token", byBookingId === "0");

const byManage = must(`select count(*) from bookings where manage_token = '${heldManage}';`);
check("legitimate management token still finds its booking", byManage === "1");

const unknownManage = must(`select count(*) from bookings where manage_token = '${randomUUID()}';`);
check("an unknown management token finds no booking", unknownManage === "0");

must(`
insert into payments (stripe_id, booking_id, status)
values ('held_test_ref', '${liveId}', 'paid');
`);
must(`
insert into payments (stripe_id, booking_id, status)
values ('held_test_ref', '${liveId}', 'paid')
on conflict (stripe_id) do update set status = excluded.status;
`);
must(`update bookings set status = 'confirmed' where id = '${liveId}'`);
const confirmedCount = must(`
select count(*) from bookings where id = '${liveId}' and status = 'confirmed';
`);
const paymentCount = must(`select count(*) from payments where stripe_id = 'held_test_ref';`);
check(
  "duplicate payment processing cannot create inconsistent booking states",
  paymentCount === "1" && confirmedCount === "1",
);

must(`delete from bookings where vendor_id = '${vendor}'`);
const raceSql = `
insert into bookings (vendor_id, starts_at, ends_at, status, hold_until)
values ('${vendor}', '2027-03-01 10:00:00+00', '2027-03-01 11:00:00+00', 'pending', now() + interval '45 minutes');
`;
function raceOnce() {
  return new Promise((resolve) => {
    const child = spawn(
      "sudo",
      ["-u", "postgres", "psql", "-d", "held_stage1", "-v", "ON_ERROR_STOP=1", "-c", raceSql],
      { encoding: "utf8" },
    );
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (code) => resolve({ code, stderr }));
  });
}
const raced = await Promise.all([raceOnce(), raceOnce(), raceOnce()]);
const winners = raced.filter((item) => item.code === 0).length;
const active = must(`
select count(*) from bookings
where vendor_id = '${vendor}' and status = 'pending';
`);
check(
  "two concurrent customers cannot obtain conflicting active holds",
  winners === 1 && active === "1",
  `winners=${winners} active=${active}`,
);

const migrationText = readFileSync(migration034, "utf8");
check(
  "034 migration file keeps expiration out of the exclusion predicate",
  !/where \(status in \('pending', 'confirmed'\)[\s\S]*hold_until/.test(migrationText),
);

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage1"], {
  encoding: "utf8",
});

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 1 security checks passed");
