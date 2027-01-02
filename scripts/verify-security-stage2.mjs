/**
 * Stage 2 regression checks. Local logic and local Postgres only.
 * Does not call production, Paystack, or Supabase.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseHoldCookie } from "../src/lib/booking-access.ts";
import { eligibleRecoverableMembers } from "../src/lib/series.ts";
import {
  paymentLooksRefunded,
  refundConfirmationAllowed,
  unallocatedPaymentRow,
  unallocatedRecordResult,
} from "../src/lib/unallocated-payment.ts";
import {
  bookingBelongsToVendor,
  bookingGroupConfirmed,
  customerMaySeePrivateBookingDetails,
  successPageDisclosure,
} from "../src/lib/success-view.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration034 = join(root, "supabase/migrations/034_slot_holds.sql");
const migration035 = join(root, "supabase/migrations/035_paid_unallocated.sql");
const migration036 = join(root, "supabase/migrations/036_cancellation_safety.sql");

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
  cancellation_reason: "hold_expired",
};
const siblingMember = {
  id: randomUUID(),
  vendor_id: vendorA,
  series_id: seriesId,
  hold_token: seriesHold,
  status: "cancelled",
  cancellation_reason: "hold_expired",
};
const unrelatedCancelled = {
  id: randomUUID(),
  vendor_id: vendorA,
  series_id: null,
  hold_token: randomBytes(18).toString("hex"),
  status: "cancelled",
  cancellation_reason: "hold_expired",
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
    paymentFulfill.includes("record_unallocated_payment") &&
    paymentFulfill.includes("isTerminalFulfillmentStatus") &&
    !paymentFulfill.includes('from("payments").upsert(row') &&
    readFileSync(join(root, "src/lib/unallocated-payment.ts"), "utf8").includes(
      'fulfillment_status: "unallocated"',
    ) &&
    paymentFulfill.includes("paymentAllocated"),
);
check(
  "Paystack webhook signature verification remains in place",
  paystackWebhook.includes("paystackSignatureOk") &&
    paystackWebhook.includes("Invalid signature."),
);

const stripeWebhook = readFileSync(
  join(root, "src/app/api/webhooks/stripe/route.ts"),
  "utf8",
);
check(
  "missing fulfillment marker is never stripped from an unallocated payment write",
  !paymentFulfill.includes("delete row.fulfillment_status") &&
    unallocatedPaymentRow({
      bookingId,
      reference: "held_test",
      amountCents: 3000,
      provider: "paystack",
    }).fulfillment_status === "unallocated" &&
    unallocatedRecordResult('column "fulfillment_status" does not exist').ok ===
      false &&
    unallocatedRecordResult('column "fulfillment_status" does not exist')
      .retryable === true,
);
check(
  "webhooks do not acknowledge fulfillment before a durable unallocated record",
  paystackWebhook.includes("result.retryable") &&
    stripeWebhook.includes("result.retryable") &&
    paystackWebhook.includes("status: 500") &&
    stripeWebhook.includes("status: 500"),
);
check(
  "a refund request is not treated as a confirmed refund",
  refundConfirmationAllowed({
    confirmed: false,
    refundReference: "rf_123",
    refundedAt: "2027-01-02T00:00:00Z",
  }) === false &&
    paymentLooksRefunded({
      fulfillmentStatus: "refund_pending",
      refundReference: null,
      refundedAt: null,
    }) === false,
);
check(
  "a confirmed refund needs the provider reference and timestamp",
  refundConfirmationAllowed({
    confirmed: true,
    refundReference: "rf_123",
    refundedAt: "2027-01-02T00:00:00Z",
  }) === true &&
    paymentLooksRefunded({
      fulfillmentStatus: "refunded",
      refundReference: "rf_123",
      refundedAt: "2027-01-02T00:00:00Z",
    }) === true,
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
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage2_pre035"]);
must("create database held_stage2", "postgres");
must("create database held_stage2_pre035", "postgres");
must(`
create table public.payments (
  booking_id uuid not null,
  stripe_id text unique,
  amount_cents integer not null default 0,
  status text not null default 'pending',
  provider text not null default 'paystack'
);
`, "held_stage2_pre035");
const missingMarker = psql(
  `insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
   values ('${randomUUID()}', 'held_missing_035', 3000, 'paid', 'paystack', 'unallocated')`,
  "held_stage2_pre035",
);
const unmarkedPaid = must(
  `select count(*) from payments where stripe_id = 'held_missing_035'`,
  "held_stage2_pre035",
);
check(
  "missing migration 035 does not silently create an unallocated payment without its marker",
  missingMarker.status !== 0 && unmarkedPaid === "0",
  missingMarker.stderr.trim(),
);
must(`
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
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
check("036 applies", psqlFile(migration036).status === 0, psqlFile(migration036).stderr);
check("036 can be applied again", psqlFile(migration036).status === 0, psqlFile(migration036).stderr);
must(`
grant usage on schema public to service_role, anon, authenticated;
grant select, insert, update on public.bookings to service_role;
grant select, insert, update on public.payments to service_role;
`);
const anonExec = psql(`
set role anon;
select public.allocate_paid_bookings(array['${randomUUID()}'::uuid], 'held_anon', 1000, 'paystack', '${randomUUID()}'::uuid);
`);
const authExec = psql(`
set role authenticated;
select public.allocate_paid_bookings(array['${randomUUID()}'::uuid], 'held_auth', 1000, 'paystack', '${randomUUID()}'::uuid);
`);
check(
  "anon cannot execute allocate_paid_bookings",
  anonExec.status !== 0 && /permission denied|must be owner/i.test(anonExec.stderr),
  anonExec.stderr.trim(),
);
check(
  "authenticated cannot execute allocate_paid_bookings",
  authExec.status !== 0 && /permission denied|must be owner/i.test(authExec.stderr),
  authExec.stderr.trim(),
);

const vendor = randomUUID();
const series = randomUUID();
const hold = randomBytes(18).toString("hex");
const first = randomUUID();
const second = randomUUID();
const stranger = randomUUID();

must(`
insert into bookings (id, vendor_id, series_id, starts_at, ends_at, status, hold_until, hold_token, cancellation_reason)
values
  ('${first}', '${vendor}', '${series}', '2027-08-01 10:00+00', '2027-08-01 11:00+00', 'cancelled', now() - interval '5 minutes', '${hold}', 'hold_expired'),
  ('${second}', '${vendor}', '${series}', '2027-08-08 10:00+00', '2027-08-08 11:00+00', 'cancelled', now() - interval '5 minutes', '${hold}', 'hold_expired'),
  ('${stranger}', '${vendor}', null, '2027-08-01 10:00+00', '2027-08-01 11:00+00', 'cancelled', now() - interval '5 minutes', 'dddddddddddddddddddddddddddddddddddd', 'hold_expired');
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

must(`update bookings set status = 'cancelled', cancellation_reason = 'customer' where id = '${second}'`);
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
check(
  "a retry does not revive a series member cancelled after allocation",
  retry === "allocated" && repaired === "cancelled",
  `${retry} ${repaired}`,
);
const retryStates = must(`
select string_agg(status, ',' order by starts_at) from bookings where series_id = '${series}';
`);
check(
  "webhook retry does not duplicate payment records or corrupt booking state",
  paymentCount === "1" && retryStates === "confirmed,cancelled",
  `${paymentCount} ${retryStates}`,
);

const mixedPrimary = randomUUID();
const mixedHold = randomBytes(18).toString("hex");
must(`
insert into bookings (id, vendor_id, series_id, starts_at, ends_at, status, hold_until, hold_token, cancellation_reason)
values ('${mixedPrimary}', '${vendor}', '${series}', '2027-08-15 10:00+00', '2027-08-15 11:00+00', 'cancelled', now() - interval '5 minutes', '${mixedHold}', 'hold_expired');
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
insert into bookings (id, vendor_id, series_id, starts_at, ends_at, status, hold_until, hold_token, cancellation_reason)
values
  ('${memberA}', '${conflictVendor}', '${conflictSeries}', '2027-09-01 10:00+00', '2027-09-01 11:00+00', 'cancelled', now() - interval '5 minutes', '${conflictHold}', 'hold_expired'),
  ('${memberB}', '${conflictVendor}', '${conflictSeries}', '2027-09-08 10:00+00', '2027-09-08 11:00+00', 'cancelled', now() - interval '5 minutes', '${conflictHold}', 'hold_expired');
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
const conflictConfirmed = must(`
select count(*) from bookings where series_id = '${conflictSeries}' and status = 'confirmed';
`);
const conflictPayRow = must(`
select status || ' ' || amount_cents || ' ' || provider from payments where stripe_id = 'held_series_conflict';
`);
check(
  "a series slot conflict does not falsely report full series success",
  conflict === "unallocated" && conflictStates !== "confirmed,confirmed" && conflictPay === "unallocated",
  `${conflict} ${conflictStates} ${conflictPay}`,
);
check(
  "failed allocation preserves the paid payment and does not partially confirm a series",
  conflictPay === "unallocated" &&
    conflictConfirmed === "0" &&
    conflictPayRow === "paid 5000 paystack",
  `${conflictPay} ${conflictConfirmed} ${conflictPayRow}`,
);

const lateVendor = randomUUID();
const lateBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, hold_until, cancellation_reason)
values ('${lateBooking}', '${lateVendor}', '2027-10-01 10:00+00', '2027-10-01 11:00+00', 'cancelled', now() - interval '2 minutes', 'hold_expired');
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

must(
  `
  create table if not exists public.bookings (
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
  `,
  "held_stage2_pre035",
);
check(
  "035 applies after a previously missing marker",
  psqlFile(migration034, "held_stage2_pre035").status === 0 &&
    psqlFile(migration035, "held_stage2_pre035").status === 0,
);
const retryBooking = randomUUID();
must(
  `
  insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
  values ('${retryBooking}', 'held_retry_035', 3000, 'paid', 'paystack', 'unallocated')
  on conflict (stripe_id) do update
    set status = 'paid', fulfillment_status = 'unallocated';
  insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
  values ('${retryBooking}', 'held_retry_035', 3000, 'paid', 'paystack', 'unallocated')
  on conflict (stripe_id) do update
    set status = 'paid', fulfillment_status = 'unallocated';
  `,
  "held_stage2_pre035",
);
const retryCount = must(
  `select count(*) || ' ' || min(fulfillment_status) from payments where stripe_id = 'held_retry_035'`,
  "held_stage2_pre035",
);
check(
  "retrying after migration 035 is installed records the payment exactly once",
  retryCount === "1 unallocated",
  retryCount,
);

must(`
select public.mark_unallocated_refund_pending('held_late_pay', 'Refund requested in Paystack');
`);
const pendingRefund = must(`
select fulfillment_status || ' ' || coalesce(refund_reference, '') || ' ' || coalesce(refunded_at::text, '')
from payments where stripe_id = 'held_late_pay';
`);
check(
  "a failed or pending refund is never shown as refunded",
  pendingRefund.startsWith("refund_pending") &&
    paymentLooksRefunded({
      fulfillmentStatus: "refund_pending",
      refundReference: null,
      refundedAt: null,
    }) === false,
  pendingRefund,
);
const failedConfirm = psql(`
select public.confirm_unallocated_refund('held_late_pay', '', now(), 'missing provider id');
`);
const stillPending = must(`
select fulfillment_status from payments where stripe_id = 'held_late_pay';
`);
check(
  "a refund without a provider reference stays unrefunded",
  failedConfirm.status !== 0 && stillPending === "refund_pending",
  `${failedConfirm.stderr.trim()} ${stillPending}`,
);
must(`
select public.confirm_unallocated_refund(
  'held_late_pay',
  'rf_confirmed_1',
  '2027-01-02 12:00:00+00',
  'Paystack refund confirmed'
);
`);
const confirmedRefund = must(`
select fulfillment_status || ' ' || refund_reference || ' ' || (refunded_at is not null)::text
from payments where stripe_id = 'held_late_pay';
`);
check(
  "a confirmed refund is recorded accurately",
  confirmedRefund === "refunded rf_confirmed_1 true",
  confirmedRefund,
);

const raceVendor = randomUUID();
const raceA = randomUUID();
const raceB = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, hold_until, cancellation_reason)
values
  ('${raceA}', '${raceVendor}', '2027-11-01 10:00+00', '2027-11-01 11:00+00', 'cancelled', now() - interval '2 minutes', 'hold_expired'),
  ('${raceB}', '${raceVendor}', '2027-11-01 10:00+00', '2027-11-01 11:00+00', 'cancelled', now() - interval '2 minutes', 'hold_expired');
`);
function allocateOnce(bookingId, reference) {
  return new Promise((resolve) => {
    const child = spawn(
      "sudo",
      [
        "-u",
        "postgres",
        "psql",
        "-d",
        "held_stage2",
        "-v",
        "ON_ERROR_STOP=1",
        "-qAt",
        "-c",
        `select public.allocate_paid_bookings(array['${bookingId}'::uuid], '${reference}', 3000, 'paystack', '${bookingId}'::uuid);`,
      ],
      { encoding: "utf8" },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (code) => resolve({ status: code, stdout, stderr }));
  });
}
const raced = await Promise.all([
  allocateOnce(raceA, "held_race_a"),
  allocateOnce(raceB, "held_race_b"),
]);
const raceConfirmed = must(`
select count(*) from bookings
where vendor_id = '${raceVendor}' and status = 'confirmed';
`);
const raceAllocated = must(`
select count(*) from payments
where stripe_id in ('held_race_a', 'held_race_b') and fulfillment_status = 'allocated';
`);
check(
  "concurrent allocation attempts cannot double-book the same slot",
  raceConfirmed === "1" && raceAllocated === "1",
  `confirmed=${raceConfirmed} allocated=${raceAllocated} results=${raced
    .map((item) => (item.stdout || item.stderr || "").trim())
    .join(" | ")}`,
);

const serviceBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${serviceBooking}', '${randomUUID()}', '2027-12-01 10:00+00', '2027-12-01 11:00+00', 'pending');
`);
const serviceExec = psql(`
set role service_role;
select public.allocate_paid_bookings(
  array['${serviceBooking}'::uuid],
  'held_service_role',
  2000,
  'paystack',
  '${serviceBooking}'::uuid
);
`);
check(
  "service_role can execute allocate_paid_bookings",
  serviceExec.status === 0 && (serviceExec.stdout || "").includes("allocated"),
  (serviceExec.stderr || serviceExec.stdout || "").trim(),
);

const terminalBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${terminalBooking}', '${randomUUID()}', '2027-12-15 10:00+00', '2027-12-15 11:00+00', 'cancelled');
`);

function seedTerminal(reference, status, refundReference, refundedAt) {
  must(`
    insert into payments (
      booking_id, stripe_id, amount_cents, status, provider, fulfillment_status,
      refund_reference, refunded_at
    ) values (
      '${terminalBooking}',
      '${reference}',
      4100,
      'paid',
      'paystack',
      '${status}',
      ${refundReference ? `'${refundReference}'` : "null"},
      ${refundedAt ? `'${refundedAt}'` : "null"}
    );
  `);
}

function paymentSnapshot(reference) {
  return must(`
    select fulfillment_status || '|' || coalesce(refund_reference, '') || '|' || coalesce(refunded_at::text, '') || '|' || amount_cents || '|' || provider
    from payments where stripe_id = '${reference}';
  `);
}

const freshRecord = must(`
select public.record_unallocated_payment(
  '${terminalBooking}'::uuid,
  'held_fresh_unallocated',
  4100,
  'paystack'
);
`);
const freshRow = must(`
select (select count(*) from payments where stripe_id = 'held_fresh_unallocated')
  || ' ' || fulfillment_status || ' ' || status
from payments where stripe_id = 'held_fresh_unallocated';
`);
check(
  "normal unallocated recording still works",
  freshRecord === "unallocated" && freshRow === "1 unallocated paid",
  `${freshRecord} ${freshRow}`,
);

seedTerminal("held_replay_pending", "refund_pending", null, null);
const pendingBefore = paymentSnapshot("held_replay_pending");
const pendingReplay = must(`
select public.record_unallocated_payment(
  '${terminalBooking}'::uuid,
  'held_replay_pending',
  9999,
  'stripe'
);
`);
check(
  "replayed webhook after refund_pending does not change the state",
  pendingReplay === "refund_pending" &&
    paymentSnapshot("held_replay_pending") === pendingBefore,
  `${pendingReplay} ${paymentSnapshot("held_replay_pending")}`,
);

seedTerminal(
  "held_replay_refunded",
  "refunded",
  "rf_keep_1",
  "2027-01-02 12:00:00+00",
);
const refundedBefore = paymentSnapshot("held_replay_refunded");
const refundedReplay = must(`
select public.record_unallocated_payment(
  '${terminalBooking}'::uuid,
  'held_replay_refunded',
  9999,
  'stripe'
);
`);
const refundedAfter = paymentSnapshot("held_replay_refunded");
check(
  "replayed webhook after refunded does not change the state",
  refundedReplay === "refunded" && refundedAfter === refundedBefore,
  `${refundedReplay} ${refundedAfter}`,
);
check(
  "existing refund_reference and refunded_at remain unchanged",
  refundedAfter.includes("rf_keep_1") && refundedAfter.includes("2027-01-02"),
  refundedAfter,
);

seedTerminal("held_replay_resolved", "resolved", null, null);
const resolvedBefore = paymentSnapshot("held_replay_resolved");
const resolvedReplay = must(`
select public.record_unallocated_payment(
  '${terminalBooking}'::uuid,
  'held_replay_resolved',
  9999,
  'stripe'
);
`);
check(
  "replayed webhook after resolved does not change the state",
  resolvedReplay === "resolved" &&
    paymentSnapshot("held_replay_resolved") === resolvedBefore,
  `${resolvedReplay} ${paymentSnapshot("held_replay_resolved")}`,
);

const terminalVendor = must(`
select vendor_id from bookings where id = '${terminalBooking}';
`);
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values (
  '${randomUUID()}',
  '${terminalVendor}',
  '2027-12-15 10:00+00',
  '2027-12-15 11:00+00',
  'confirmed'
);
`);
const occupiedReplay = must(`
select public.record_unallocated_payment(
  '${terminalBooking}'::uuid,
  'held_replay_refunded',
  4100,
  'paystack'
);
`);
check(
  "an occupied-slot retry cannot overwrite a terminal payment state",
  occupiedReplay === "refunded" &&
    paymentSnapshot("held_replay_refunded") === refundedBefore,
  `${occupiedReplay} ${paymentSnapshot("held_replay_refunded")}`,
);

function recordOnce(reference) {
  return new Promise((resolve) => {
    const child = spawn(
      "sudo",
      [
        "-u",
        "postgres",
        "psql",
        "-d",
        "held_stage2",
        "-v",
        "ON_ERROR_STOP=1",
        "-qAt",
        "-c",
        `select public.record_unallocated_payment('${terminalBooking}'::uuid, '${reference}', 4100, 'paystack');`,
      ],
      { encoding: "utf8" },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (code) => resolve({ status: code, stdout, stderr }));
  });
}
const concurrentTerminal = await Promise.all([
  recordOnce("held_replay_refunded"),
  recordOnce("held_replay_refunded"),
  recordOnce("held_replay_refunded"),
]);
check(
  "concurrent retries cannot regress payment state",
  concurrentTerminal.every((item) => (item.stdout || "").trim() === "refunded") &&
    paymentSnapshot("held_replay_refunded") === refundedBefore,
  concurrentTerminal.map((item) => (item.stdout || item.stderr || "").trim()).join(" | "),
);

const allocatedStill = must(`
select fulfillment_status from payments where stripe_id = 'held_series_ok';
`);
check(
  "normal successful allocation still works",
  allocatedStill === "allocated",
  allocatedStill,
);

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage2"]);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage2_pre035"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 2 security checks passed");
