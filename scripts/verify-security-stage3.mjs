/**
 * Stage 3 cancellation and payment-safety checks.
 * Local logic and local Postgres only. Does not call production.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  cancelledBookingIsClosed,
  cancelledBookingMayRecover,
} from "../src/lib/cancellation.ts";
import { successPageDisclosure } from "../src/lib/success-view.ts";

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

function psql(sql, db = "held_stage3") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage3") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage3") {
  const result = psql(sql, db);
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "psql failed");
  return (result.stdout || "").trim();
}

check(
  "an expired hold may be recovered and an intentional cancel may not",
  cancelledBookingMayRecover({ status: "cancelled", cancellationReason: "hold_expired" }) &&
    cancelledBookingIsClosed({ status: "cancelled", cancellationReason: "customer" }) &&
    cancelledBookingIsClosed({ status: "cancelled", cancellationReason: null }),
);
check(
  "an allocated payment on a cancelled booking is not shown as unallocated",
  successPageDisclosure({
    vendorMatch: true,
    bookingConfirmed: false,
    paymentRecorded: true,
    authorized: true,
    bookingCancelled: true,
  }).cancelled === true &&
    successPageDisclosure({
      vendorMatch: true,
      bookingConfirmed: false,
      paymentRecorded: true,
      authorized: true,
      bookingCancelled: true,
    }).unallocated === false,
);

const stripeWebhook = readFileSync(join(root, "src/app/api/webhooks/stripe/route.ts"), "utf8");
check(
  "Stripe keeps signature verification and retries only unrecorded outcomes",
  stripeWebhook.includes("constructEvent") &&
    stripeWebhook.includes("result.retryable") &&
    stripeWebhook.includes("status: 500") &&
    stripeWebhook.includes("This booking was cancelled.") &&
    !stripeWebhook.includes("status: 400 });\n    }\n  }\n\n  if (\n    event.type === \"checkout.session.expired\""),
);

if (spawnSync("pg_isready", { encoding: "utf8" }).status !== 0) {
  console.error("fail  local Postgres is not running");
  process.exit(1);
}

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage3"]);
must("create database held_stage3", "postgres");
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
  provider text not null default 'paystack',
  held_fee_cents integer,
  created_at timestamptz not null default now()
);
grant usage on schema public to service_role, anon, authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant select on public.payments to anon;
`);

check("034 applies", psqlFile(migration034).status === 0, psqlFile(migration034).stderr);
check("035 applies", psqlFile(migration035).status === 0, psqlFile(migration035).stderr);

const vendor = randomUUID();
const confirmedBooking = randomUUID();
const cancelledBooking = randomUUID();
const refundedBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values
  ('${confirmedBooking}', '${vendor}', '2027-05-01 10:00+00', '2027-05-01 11:00+00', 'confirmed'),
  ('${cancelledBooking}', '${vendor}', '2027-05-02 10:00+00', '2027-05-02 11:00+00', 'cancelled'),
  ('${refundedBooking}', '${vendor}', '2027-05-03 10:00+00', '2027-05-03 11:00+00', 'confirmed');
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status, refund_reference, refunded_at)
values
  ('${confirmedBooking}', 'held_hist_confirmed', 4200, 'paid', 'paystack', null, null, null),
  ('${cancelledBooking}', 'held_hist_cancelled', 4300, 'paid', 'stripe', null, null, null),
  ('${refundedBooking}', 'held_hist_refunded', 4400, 'paid', 'paystack', 'refunded', 'rf_keep', '2027-01-02 12:00:00+00');
`);

check("036 applies", psqlFile(migration036).status === 0, psqlFile(migration036).stderr);
check("036 can be applied again", psqlFile(migration036).status === 0, psqlFile(migration036).stderr);

const backfill = must(`
select
  (select fulfillment_status || ' ' || amount_cents || ' ' || provider || ' ' || booking_id from payments where stripe_id = 'held_hist_confirmed')
  || '|' ||
  (select coalesce(fulfillment_status, 'NULL') || ' ' || amount_cents || ' ' || provider || ' ' || stripe_id from payments where stripe_id = 'held_hist_cancelled')
  || '|' ||
  (select fulfillment_status || ' ' || refund_reference || ' ' || amount_cents from payments where stripe_id = 'held_hist_refunded')
`);
check(
  "historical backfill allocates only confident confirmed payments and preserves refunds",
  backfill ===
    `allocated 4200 paystack ${confirmedBooking}|NULL 4300 stripe held_hist_cancelled|refunded rf_keep 4400`,
  backfill,
);
const unresolved = must(`
select count(*) from payments
where status = 'paid' and fulfillment_status is null
`);
check("ambiguous cancelled historical payments stay unresolved", unresolved === "1", unresolved);

must(`grant select, insert, update on public.bookings to service_role`);
must(`grant select, insert, update on public.payments to service_role`);

const dash = psql(`
set role authenticated;
select booking_id, amount_cents, held_fee_cents, status from payments where status = 'paid';
select held_fee_cents, amount_cents, status, created_at from payments where status = 'paid';
`);
check(
  "authenticated vendor dashboard payment columns remain readable",
  dash.status === 0,
  dash.stderr.trim(),
);
const secretCols = psql(`
set role authenticated;
select stripe_id, fulfillment_status, refund_reference from payments;
`);
check(
  "authenticated cannot read payment reconciliation columns",
  secretCols.status !== 0 && /permission denied/i.test(secretCols.stderr),
  secretCols.stderr.trim(),
);

const triggerPriv = must(`
select has_function_privilege('anon', 'public.expire_stale_holds_before_write()', 'execute')
  || ' ' || has_function_privilege('authenticated', 'public.expire_stale_holds_before_write()', 'execute')
  || ' ' || has_function_privilege('service_role', 'public.expire_stale_holds()', 'execute')
`);
check(
  "trigger function execute is revoked from anon and authenticated",
  triggerPriv === "false false true",
  triggerPriv,
);
const triggerStillWorks = psql(`
insert into bookings (vendor_id, starts_at, ends_at, status, hold_until)
values ('${vendor}', '2027-06-01 10:00+00', '2027-06-01 11:00+00', 'pending', now() - interval '1 minute');
insert into bookings (vendor_id, starts_at, ends_at, status, hold_until)
values ('${vendor}', '2027-06-01 10:00+00', '2027-06-01 11:00+00', 'pending', now() + interval '30 minutes');
`);
const expiredReason = must(`
select cancellation_reason from bookings
where vendor_id = '${vendor}' and starts_at = '2027-06-01 10:00+00' and status = 'cancelled'
`);
check(
  "hold trigger still expires a stale hold and records hold_expired",
  triggerStillWorks.status === 0 && expiredReason === "hold_expired",
  `${triggerStillWorks.stderr.trim()} ${expiredReason}`,
);

function allocate(ids, reference, amount, provider, primary) {
  return must(`
    select public.allocate_paid_bookings(
      array[${ids.map((id) => `'${id}'::uuid`).join(",")}],
      '${reference}',
      ${amount},
      '${provider}',
      '${primary}'::uuid
    );
  `);
}

const paidThenCancel = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, hold_token)
values ('${paidThenCancel}', '${vendor}', '2027-07-01 10:00+00', '2027-07-01 11:00+00', 'confirmed', 'hold-paid-cancel');
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values ('${paidThenCancel}', 'held_paid_then_cancel', 3000, 'paid', 'paystack', 'allocated');
update bookings set status = 'cancelled', cancellation_reason = 'customer' where id = '${paidThenCancel}';
`);
const paidCancelRetry = allocate([paidThenCancel], "held_paid_then_cancel", 3000, "paystack", paidThenCancel);
const paidCancelState = must(`select status || ' ' || cancellation_reason from bookings where id = '${paidThenCancel}'`);
check(
  "paid booking cancelled before fulfillment retry stays cancelled",
  paidCancelRetry === "allocated" && paidCancelState === "cancelled customer",
  `${paidCancelRetry} ${paidCancelState}`,
);

const legacyCancel = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${legacyCancel}', '${vendor}', '2027-07-02 10:00+00', '2027-07-02 11:00+00', 'cancelled');
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values ('${legacyCancel}', 'held_legacy_null_cancel', 3100, 'paid', 'paystack', null);
`);
const legacyRetry = allocate([legacyCancel], "held_legacy_null_cancel", 9999, "stripe", legacyCancel);
const legacyState = must(`
select b.status || ' ' || coalesce(p.fulfillment_status, 'NULL') || ' ' || p.amount_cents || ' ' || p.provider
from bookings b join payments p on p.booking_id = b.id
where b.id = '${legacyCancel}'
`);
check(
  "existing paid booking with NULL fulfillment stays cancelled after intentional or unknown cancel",
  legacyRetry === "cancelled" && legacyState === "cancelled NULL 3100 paystack",
  `${legacyRetry} ${legacyState}`,
);

const customerCancel = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${customerCancel}', '${vendor}', '2027-07-03 10:00+00', '2027-07-03 11:00+00', 'pending');
`);
check("customer-cancel setup allocates", allocate([customerCancel], "held_customer_cancel", 3200, "paystack", customerCancel) === "allocated");
must(`update bookings set status = 'cancelled', cancellation_reason = 'customer' where id = '${customerCancel}'`);
const customerRetry = allocate([customerCancel], "held_customer_cancel", 8800, "stripe", customerCancel);
const customerAfter = must(`
select b.status || ' ' || p.amount_cents || ' ' || p.provider || ' ' || p.booking_id || ' ' || p.fulfillment_status
from bookings b join payments p on p.stripe_id = 'held_customer_cancel'
where b.id = '${customerCancel}'
`);
check(
  "already allocated payment followed by customer cancellation stays cancelled and keeps payment details",
  customerRetry === "allocated" &&
    customerAfter === `cancelled 3200 paystack ${customerCancel} allocated`,
  `${customerRetry} ${customerAfter}`,
);

const vendorCancel = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${vendorCancel}', '${vendor}', '2027-07-04 10:00+00', '2027-07-04 11:00+00', 'pending');
`);
check("vendor-cancel setup allocates", allocate([vendorCancel], "held_vendor_cancel", 3300, "paystack", vendorCancel) === "allocated");
must(`update bookings set status = 'cancelled', cancellation_reason = 'vendor' where id = '${vendorCancel}'`);
const vendorRetry = allocate([vendorCancel], "held_vendor_cancel", 3300, "paystack", vendorCancel);
const vendorState = must(`select status from bookings where id = '${vendorCancel}'`);
check(
  "already allocated payment followed by vendor cancellation stays cancelled",
  vendorRetry === "allocated" && vendorState === "cancelled",
  `${vendorRetry} ${vendorState}`,
);

const series = randomUUID();
const seriesA = randomUUID();
const seriesB = randomUUID();
must(`
insert into bookings (id, vendor_id, series_id, starts_at, ends_at, status, hold_token)
values
  ('${seriesA}', '${vendor}', '${series}', '2027-07-05 10:00+00', '2027-07-05 11:00+00', 'pending', 'series-hold'),
  ('${seriesB}', '${vendor}', '${series}', '2027-07-12 10:00+00', '2027-07-12 11:00+00', 'pending', 'series-hold');
`);
check(
  "series setup allocates",
  allocate([seriesA, seriesB], "held_series_cancel", 6400, "paystack", seriesA) === "allocated",
);
must(`
update bookings
set status = 'cancelled', cancellation_reason = 'series'
where series_id = '${series}'
`);
const seriesRetry = allocate([seriesA, seriesB], "held_series_cancel", 6400, "paystack", seriesA);
const seriesStates = must(`
select string_agg(status, ',' order by starts_at) from bookings where series_id = '${series}'
`);
check(
  "series cancellation after successful allocation is not revived",
  seriesRetry === "allocated" && seriesStates === "cancelled,cancelled",
  `${seriesRetry} ${seriesStates}`,
);

const lateOk = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${lateOk}', '${vendor}', '2027-07-06 10:00+00', '2027-07-06 11:00+00', 'cancelled', 'hold_expired');
`);
const lateRecovered = allocate([lateOk], "held_late_ok", 3400, "paystack", lateOk);
const lateOkState = must(`select status || ' ' || coalesce(cancellation_reason, 'NULL') from bookings where id = '${lateOk}'`);
check(
  "expired unpaid hold receiving a valid late payment can be confirmed",
  lateRecovered === "allocated" && lateOkState === "confirmed NULL",
  `${lateRecovered} ${lateOkState}`,
);

const lateTaken = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${lateTaken}', '${vendor}', '2027-07-07 10:00+00', '2027-07-07 11:00+00', 'cancelled', 'hold_expired');
insert into bookings (vendor_id, starts_at, ends_at, status)
values ('${vendor}', '2027-07-07 10:00+00', '2027-07-07 11:00+00', 'confirmed');
`);
const lateConflict = allocate([lateTaken], "held_late_taken", 3500, "paystack", lateTaken);
const lateTakenState = must(`
select b.status || ' ' || p.fulfillment_status
from bookings b join payments p on p.stripe_id = 'held_late_taken'
where b.id = '${lateTaken}'
`);
check(
  "late payment where another customer occupied the slot stays unallocated",
  lateConflict === "unallocated" && lateTakenState === "cancelled unallocated",
  `${lateConflict} ${lateTakenState}`,
);

const repeat = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${repeat}', '${vendor}', '2027-07-08 10:00+00', '2027-07-08 11:00+00', 'pending');
`);
function allocateOnce(reference) {
  return new Promise((resolve) => {
    const child = spawn(
      "sudo",
      [
        "-u",
        "postgres",
        "psql",
        "-d",
        "held_stage3",
        "-v",
        "ON_ERROR_STOP=1",
        "-qAt",
        "-c",
        `select public.allocate_paid_bookings(array['${repeat}'::uuid], '${reference}', 3600, 'paystack', '${repeat}'::uuid);`,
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
const concurrent = await Promise.all([
  allocateOnce("held_repeat"),
  allocateOnce("held_repeat"),
  allocateOnce("held_repeat"),
]);
const repeatCount = must(`select count(*) || ' ' || min(fulfillment_status) || ' ' || min(amount_cents) from payments where stripe_id = 'held_repeat'`);
check(
  "repeated and concurrent webhook delivery stays allocated once",
  concurrent.every((item) => (item.stdout || "").trim() === "allocated") &&
    repeatCount === "1 allocated 3600",
  `${concurrent.map((item) => (item.stdout || item.stderr || "").trim()).join(" | ")} ${repeatCount}`,
);

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage3"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3 security checks passed");
