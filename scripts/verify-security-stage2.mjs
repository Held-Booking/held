/**
 * Stage 2 regression checks. Local logic and local Postgres only.
 * Does not call production, Paystack, or Supabase.
 */
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseHoldCookie } from "../src/lib/booking-access.ts";
import { eligibleRecoverableMembers } from "../src/lib/series.ts";
import {
  bookingBelongsToVendor,
  bookingGroupConfirmed,
  customerMaySeePrivateBookingDetails,
  successPageDisclosure,
} from "../src/lib/success-view.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration034 = join(root, "supabase/migrations/034_slot_holds.sql");
const migration035 = join(root, "supabase/migrations/035_paid_unallocated.sql");

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const bookingId = randomUUID();
const holdToken = randomBytes(18).toString("hex");
const vendorA = randomUUID();
const vendorB = randomUUID();

const paidNoProof = successPageDisclosure({
  vendorMatch: true,
  bookingConfirmed: true,
  paymentRecorded: true,
  authorized: false,
});
check(
  "paid reference without customer proof reveals no private booking details",
  paidNoProof.showPrivateDetails === false &&
    paidNoProof.showManageLink === false &&
    paidNoProof.showBooked === true,
);

check(
  "valid hold-cookie proof permits the intended customer to see their own details",
  customerMaySeePrivateBookingDetails({
    bookingId,
    holdToken,
    customerEmail: "a@example.com",
    holdCookie: parseHoldCookie(`${bookingId}.${holdToken}`),
    portalEmail: null,
  }) === true &&
    successPageDisclosure({
      vendorMatch: true,
      bookingConfirmed: true,
      paymentRecorded: true,
      authorized: true,
    }).showPrivateDetails === true,
);

check(
  "valid portal session for the correct customer permits access",
  customerMaySeePrivateBookingDetails({
    bookingId,
    holdToken,
    customerEmail: "a@example.com",
    holdCookie: null,
    portalEmail: "a@example.com",
  }) === true,
);

check(
  "portal session for another email does not permit access",
  customerMaySeePrivateBookingDetails({
    bookingId,
    holdToken,
    customerEmail: "a@example.com",
    holdCookie: null,
    portalEmail: "b@example.com",
  }) === false,
);

check(
  "booking under the wrong vendor slug is rejected",
  bookingBelongsToVendor(vendorA, vendorB) === false &&
    successPageDisclosure({
      vendorMatch: false,
      bookingConfirmed: true,
      paymentRecorded: true,
      authorized: true,
    }).showPrivateDetails === false &&
    successPageDisclosure({
      vendorMatch: false,
      bookingConfirmed: true,
      paymentRecorded: true,
      authorized: true,
    }).rejected === true,
);

check(
  "valid booking and slug pair is accepted",
  bookingBelongsToVendor(vendorA, vendorA) === true,
);

check(
  "paid payment row with cancelled booking is not shown as confirmed",
  bookingGroupConfirmed({
    bookingId,
    vendorId: vendorA,
    status: "cancelled",
    fulfillmentStatus: "unallocated",
  }) === false &&
    successPageDisclosure({
      vendorMatch: true,
      bookingConfirmed: false,
      paymentRecorded: true,
      authorized: true,
    }).showBooked === false &&
    successPageDisclosure({
      vendorMatch: true,
      bookingConfirmed: false,
      paymentRecorded: true,
      authorized: true,
    }).unallocated === true,
);

const seriesHold = randomBytes(18).toString("hex");
const seriesId = randomUUID();
const primaryMember = {
  id: bookingId,
  vendor_id: vendorA,
  series_id: seriesId,
  hold_token: seriesHold,
  status: "cancelled",
};
const siblingMember = {
  id: randomUUID(),
  vendor_id: vendorA,
  series_id: seriesId,
  hold_token: seriesHold,
  status: "cancelled",
};
const unrelatedCancelled = {
  id: randomUUID(),
  vendor_id: vendorA,
  series_id: null,
  hold_token: randomBytes(18).toString("hex"),
  status: "cancelled",
};
const recoveredMembers = eligibleRecoverableMembers(primaryMember, [
  primaryMember,
  siblingMember,
  unrelatedCancelled,
]);
check(
  "expired series recovery includes every member of the same hold and series",
  recoveredMembers.map((row) => row.id).sort().join(",") ===
    [primaryMember.id, siblingMember.id].sort().join(","),
);
check(
  "unrelated cancelled bookings are excluded from series recovery",
  recoveredMembers.every((row) => row.id !== unrelatedCancelled.id),
);

const successPage = readFileSync(
  join(root, "src/app/book/[slug]/success/page.tsx"),
  "utf8",
);
const paystackConfirm = readFileSync(join(root, "src/lib/paystack-confirm.ts"), "utf8");
const paymentFulfill = readFileSync(join(root, "src/lib/payment-fulfill.ts"), "utf8");
const paystackWebhook = readFileSync(
  join(root, "src/app/api/webhooks/paystack/route.ts"),
  "utf8",
);
check(
  "success page reveals private details only after server-side disclosure",
  successPage.includes("successPageDisclosure") &&
    successPage.includes("customerMaySeePrivateBookingDetails") &&
    successPage.includes("if (!disclosure.showPrivateDetails)") &&
    successPage.includes("verifiedSlug") &&
    !/manageUrl = `\/book\/\$\{slug\}\/manage/.test(successPage),
);
check(
  "success page rejects a booking that does not belong to the URL vendor",
  successPage.includes("bookingBelongsToVendor") &&
    successPage.includes("t.success.wrongPage"),
);
check(
  "a paid payment row is not treated as proof of a confirmed booking",
  paystackConfirm.includes("bookingGroupConfirmed") &&
    !/existing\?\.status === "paid" && existing\.booking_id\) \{\s*return \{ ok: true/.test(
      paystackConfirm,
    ),
);
check(
  "fulfillment recovers the full hold group and records unallocated payments",
  paymentFulfill.includes("recoverableHoldGroup") &&
    paymentFulfill.includes("allocate_paid_bookings") &&
    paymentFulfill.includes("fulfillment_status: \"unallocated\"") &&
    paymentFulfill.includes("paymentAllocated"),
);
check(
  "Paystack webhook signature verification remains in place",
  paystackWebhook.includes("paystackSignatureOk") &&
    paystackWebhook.includes("Invalid signature."),
);

function psql(sql, db = "held_stage2") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage2") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage2") {
  const result = psql(sql, db);
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "psql failed");
  return (result.stdout || "").trim();
}

if (spawnSync("pg_isready", { encoding: "utf8" }).status !== 0) {
  console.error("fail  local Postgres is not running");
  process.exit(1);
}

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage2"]);
must("create database held_stage2", "postgres");
must(`
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role;
  end if;
end $$;
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  series_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null,
  hold_until timestamptz,
  hold_token text,
  created_at timestamptz not null default now()
);
create table public.payments (
  booking_id uuid not null,
  stripe_id text unique,
  amount_cents integer not null default 0,
  status text not null default 'pending',
  provider text not null default 'paystack'
);
`);
check("034 applies", psqlFile(migration034).status === 0);
check("035 applies", psqlFile(migration035).status === 0, psqlFile(migration035).stderr);
check("035 can be applied again", psqlFile(migration035).status === 0, psqlFile(migration035).stderr);

const vendor = randomUUID();
const series = randomUUID();
const hold = randomBytes(18).toString("hex");
const first = randomUUID();
const second = randomUUID();
const stranger = randomUUID();

must(`
insert into bookings (id, vendor_id, series_id, starts_at, ends_at, status, hold_until, hold_token)
values
  ('${first}', '${vendor}', '${series}', '2027-08-01 10:00+00', '2027-08-01 11:00+00', 'cancelled', now() - interval '5 minutes', '${hold}'),
  ('${second}', '${vendor}', '${series}', '2027-08-08 10:00+00', '2027-08-08 11:00+00', 'cancelled', now() - interval '5 minutes', '${hold}'),
  ('${stranger}', '${vendor}', null, '2027-08-01 10:00+00', '2027-08-01 11:00+00', 'cancelled', now() - interval '5 minutes', 'dddddddddddddddddddddddddddddddddddd');
`);

const recovered = must(`
select public.allocate_paid_bookings(
  array['${first}'::uuid, '${second}'::uuid],
  'held_series_ok',
  5000,
  'paystack',
  '${first}'::uuid
);
`);
const seriesStates = must(`
select string_agg(status, ',' order by starts_at) from bookings where series_id = '${series}';
`);
const strangerState = must(`select status from bookings where id = '${stranger}';`);
check("expired series holds recover all eligible members", recovered === "allocated" && seriesStates === "confirmed,confirmed", `${recovered} ${seriesStates}`);
check("unrelated cancelled bookings cannot be recovered", strangerState === "cancelled", strangerState);

must(`update bookings set status = 'cancelled' where id = '${second}'`);
const retry = must(`
select public.allocate_paid_bookings(
  array['${first}'::uuid, '${second}'::uuid],
  'held_series_ok',
  5000,
  'paystack',
  '${first}'::uuid
);
`);
const repaired = must(`select status from bookings where id = '${second}'`);
const paymentCount = must(`select count(*) from payments where stripe_id = 'held_series_ok'`);
check("a retry repairs remaining unconfirmed series members", retry === "allocated" && repaired === "confirmed");
const retryStates = must(`
select string_agg(status, ',' order by starts_at) from bookings where series_id = '${series}';
`);
check(
  "webhook retry does not duplicate payment records or corrupt booking state",
  paymentCount === "1" && retryStates === "confirmed,confirmed",
  `${paymentCount} ${retryStates}`,
);

const mixedPrimary = randomUUID();
const mixedHold = randomBytes(18).toString("hex");
must(`
insert into bookings (id, vendor_id, series_id, starts_at, ends_at, status, hold_until, hold_token)
values ('${mixedPrimary}', '${vendor}', '${series}', '2027-08-15 10:00+00', '2027-08-15 11:00+00', 'cancelled', now() - interval '5 minutes', '${mixedHold}');
`);
const mixed = must(`
select public.allocate_paid_bookings(
  array['${mixedPrimary}'::uuid, '${stranger}'::uuid],
  'held_mixed_hold',
  5000,
  'paystack',
  '${mixedPrimary}'::uuid
);
`);
const strangerAfterMixed = must(`select status from bookings where id = '${stranger}'`);
const mixedPrimaryState = must(`select status from bookings where id = '${mixedPrimary}'`);
check(
  "allocate refuses a cancelled booking from another hold",
  mixed === "unallocated" &&
    strangerAfterMixed === "cancelled" &&
    mixedPrimaryState === "cancelled",
  `${mixed} ${strangerAfterMixed} ${mixedPrimaryState}`,
);

const conflictVendor = randomUUID();
const conflictSeries = randomUUID();
const conflictHold = randomBytes(18).toString("hex");
const memberA = randomUUID();
const memberB = randomUUID();
must(`
insert into bookings (id, vendor_id, series_id, starts_at, ends_at, status, hold_until, hold_token)
values
  ('${memberA}', '${conflictVendor}', '${conflictSeries}', '2027-09-01 10:00+00', '2027-09-01 11:00+00', 'cancelled', now() - interval '5 minutes', '${conflictHold}'),
  ('${memberB}', '${conflictVendor}', '${conflictSeries}', '2027-09-08 10:00+00', '2027-09-08 11:00+00', 'cancelled', now() - interval '5 minutes', '${conflictHold}');
insert into bookings (vendor_id, starts_at, ends_at, status)
values ('${conflictVendor}', '2027-09-08 10:00+00', '2027-09-08 11:00+00', 'confirmed');
`);
const conflict = must(`
select public.allocate_paid_bookings(
  array['${memberA}'::uuid, '${memberB}'::uuid],
  'held_series_conflict',
  5000,
  'paystack',
  '${memberA}'::uuid
);
`);
const conflictStates = must(`
select string_agg(status, ',' order by starts_at) from bookings where series_id = '${conflictSeries}';
`);
const conflictPay = must(`
select fulfillment_status from payments where stripe_id = 'held_series_conflict';
`);
check(
  "a series slot conflict does not falsely report full series success",
  conflict === "unallocated" && conflictStates !== "confirmed,confirmed" && conflictPay === "unallocated",
  `${conflict} ${conflictStates} ${conflictPay}`,
);

const lateVendor = randomUUID();
const lateBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, hold_until)
values ('${lateBooking}', '${lateVendor}', '2027-10-01 10:00+00', '2027-10-01 11:00+00', 'cancelled', now() - interval '2 minutes');
insert into bookings (vendor_id, starts_at, ends_at, status)
values ('${lateVendor}', '2027-10-01 10:00+00', '2027-10-01 11:00+00', 'confirmed');
`);
const late = must(`
select public.allocate_paid_bookings(
  array['${lateBooking}'::uuid],
  'held_late_pay',
  3000,
  'paystack',
  '${lateBooking}'::uuid
);
`);
const lateBookingState = must(`select status from bookings where id = '${lateBooking}'`);
const latePay = must(`select status || ' ' || fulfillment_status from payments where stripe_id = 'held_late_pay'`);
check(
  "late payment after another customer wins the slot creates a recoverable paid-but-unallocated outcome",
  late === "unallocated" && lateBookingState === "cancelled" && latePay === "paid unallocated",
  `${late} ${lateBookingState} ${latePay}`,
);

const shownConfirmed = bookingGroupConfirmed({
  bookingId: lateBooking,
  vendorId: lateVendor,
  status: lateBookingState,
});
check(
  "paid payment row with cancelled or unconfirmed booking is not shown as confirmed",
  shownConfirmed === false,
);

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage2"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 2 security checks passed");
