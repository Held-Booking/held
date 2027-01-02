/**
 * Stage 3.1 durable payment recording checks.
 * Local logic and local Postgres only. Does not call production.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isRecordedFulfillmentStatus,
  webhookMayAcknowledge,
} from "../src/lib/unallocated-payment.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration034 = join(root, "supabase/migrations/034_slot_holds.sql");
const migration035 = join(root, "supabase/migrations/035_paid_unallocated.sql");
const migration036 = join(root, "supabase/migrations/036_cancellation_safety.sql");
const migration037 = join(root, "supabase/migrations/037_closed_payment_record.sql");

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage31") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage31") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage31") {
  const result = psql(sql, db);
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "psql failed");
  return (result.stdout || "").trim();
}

function webhookStatus(result) {
  if (result.retryable) return 500;
  if (!webhookMayAcknowledge(result)) return 500;
  return 200;
}

check(
  "HTTP 200 is refused until a verified payment outcome is durable",
  webhookStatus({ ok: false, cancelled: true, fulfillmentStatus: null }) === 500 &&
    webhookStatus({ ok: false, error: "Paid amount does not cover the deposit." }) === 500 &&
    webhookStatus({ ok: false, cancelled: true, fulfillmentStatus: "cancelled" }) === 200 &&
    webhookStatus({ ok: false, unallocated: true, fulfillmentStatus: "unallocated" }) === 200 &&
    webhookStatus({ ok: true }) === 200 &&
    webhookStatus({ ok: false, retryable: true, fulfillmentStatus: "cancelled" }) === 500 &&
    isRecordedFulfillmentStatus("cancelled") &&
    !isRecordedFulfillmentStatus(null),
);

const stripeWebhook = readFileSync(join(root, "src/app/api/webhooks/stripe/route.ts"), "utf8");
const paystackWebhook = readFileSync(join(root, "src/app/api/webhooks/paystack/route.ts"), "utf8");
const paymentFulfill = readFileSync(join(root, "src/lib/payment-fulfill.ts"), "utf8");
check(
  "Stripe and Paystack acknowledge only after a durable recorded outcome",
  stripeWebhook.includes("constructEvent") &&
    paystackWebhook.includes("paystackSignatureOk") &&
    stripeWebhook.includes("webhookMayAcknowledge") &&
    paystackWebhook.includes("webhookMayAcknowledge") &&
    stripeWebhook.includes("status: 500") &&
    paystackWebhook.includes("status: 500") &&
    paymentFulfill.includes("record_closed_payment") &&
    paymentFulfill.includes("recordClosedPayment"),
);

if (spawnSync("pg_isready", { encoding: "utf8" }).status !== 0) {
  console.error("fail  local Postgres is not running");
  process.exit(1);
}

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage31"]);
must("create database held_stage31", "postgres");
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
const confirmedSingle = randomUUID();
const confirmedMulti = randomUUID();
const confirmedPaystack = randomUUID();
const cancelledHist = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values
  ('${confirmedSingle}', '${vendor}', '2027-05-01 10:00+00', '2027-05-01 11:00+00', 'confirmed'),
  ('${confirmedMulti}', '${vendor}', '2027-05-02 10:00+00', '2027-05-02 11:00+00', 'confirmed'),
  ('${confirmedPaystack}', '${vendor}', '2027-05-03 10:00+00', '2027-05-03 11:00+00', 'confirmed'),
  ('${cancelledHist}', '${vendor}', '2027-05-04 10:00+00', '2027-05-04 11:00+00', 'cancelled');
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values
  ('${confirmedSingle}', 'cs_single_confirmed', 4200, 'paid', 'stripe', null),
  ('${confirmedMulti}', 'cs_multi_a', 4300, 'paid', 'stripe', null),
  ('${confirmedMulti}', 'cs_multi_b', 4300, 'paid', 'stripe', null),
  ('${confirmedPaystack}', 'held_${confirmedPaystack.replace(/-/g, "")}', 4400, 'paid', 'paystack', null),
  ('${confirmedPaystack}', 'cs_extra_attempt', 4400, 'paid', 'stripe', null),
  ('${confirmedPaystack}', 'heldbal_${confirmedPaystack.replace(/-/g, "")}', 1200, 'paid', 'paystack', null),
  ('${cancelledHist}', 'held_hist_cancelled', 4500, 'paid', 'stripe', null);
`);

check("036 applies", psqlFile(migration036).status === 0, psqlFile(migration036).stderr);
check("037 applies", psqlFile(migration037).status === 0, psqlFile(migration037).stderr);
check("037 can be applied again", psqlFile(migration037).status === 0, psqlFile(migration037).stderr);

const backfill = must(`
select
  (select fulfillment_status from payments where stripe_id = 'cs_single_confirmed')
  || '|' ||
  (select coalesce(fulfillment_status, 'NULL') from payments where stripe_id = 'cs_multi_a')
  || '|' ||
  (select coalesce(fulfillment_status, 'NULL') from payments where stripe_id = 'cs_multi_b')
  || '|' ||
  (select fulfillment_status from payments where stripe_id = 'held_${confirmedPaystack.replace(/-/g, "")}')
  || '|' ||
  (select coalesce(fulfillment_status, 'NULL') from payments where stripe_id = 'cs_extra_attempt')
  || '|' ||
  (select coalesce(fulfillment_status, 'NULL') from payments where stripe_id = 'heldbal_${confirmedPaystack.replace(/-/g, "")}')
  || '|' ||
  (select coalesce(fulfillment_status, 'NULL') from payments where stripe_id = 'held_hist_cancelled')
`);
check(
  "historical backfill allocates only a confident payment-to-booking relationship",
  backfill === "allocated|NULL|NULL|allocated|NULL|NULL|NULL",
  backfill,
);

must(`grant select, insert, update on public.bookings to service_role`);
must(`grant select, insert, update on public.payments to service_role`);

const closedPriv = must(`
select has_function_privilege('anon', 'public.record_closed_payment(uuid, text, integer, text)', 'execute')
  || ' ' || has_function_privilege('authenticated', 'public.record_closed_payment(uuid, text, integer, text)', 'execute')
  || ' ' || has_function_privilege('service_role', 'public.record_closed_payment(uuid, text, integer, text)', 'execute')
`);
check(
  "record_closed_payment execute is revoked from anon and authenticated",
  closedPriv === "false false true",
  closedPriv,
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

function paymentState(reference) {
  return must(`
    select coalesce(fulfillment_status, 'NULL') || ' ' || amount_cents || ' ' || provider || ' ' || booking_id || ' ' || status
    from payments where stripe_id = '${reference}'
  `);
}

function bookingState(id) {
  return must(`
    select status || ' ' || coalesce(cancellation_reason, 'NULL') from bookings where id = '${id}'
  `);
}

const customerCancel = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${customerCancel}', '${vendor}', '2027-07-01 10:00+00', '2027-07-01 11:00+00', 'cancelled', 'customer');
`);
const customerPay = allocate([customerCancel], "held_customer_paid_after_cancel", 3200, "paystack", customerCancel);
const customerPayState = paymentState("held_customer_paid_after_cancel");
check(
  "successful payment after customer cancellation is recorded and the booking stays cancelled",
  customerPay === "cancelled" &&
    customerPayState === `cancelled 3200 paystack ${customerCancel} paid` &&
    bookingState(customerCancel) === "cancelled customer" &&
    webhookStatus({ ok: false, cancelled: true, fulfillmentStatus: customerPay }) === 200,
  `${customerPay} ${customerPayState} ${bookingState(customerCancel)}`,
);

const vendorCancel = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${vendorCancel}', '${vendor}', '2027-07-02 10:00+00', '2027-07-02 11:00+00', 'cancelled', 'vendor');
`);
const vendorPay = allocate([vendorCancel], "cs_vendor_paid_after_cancel", 3300, "stripe", vendorCancel);
check(
  "successful payment after vendor cancellation is recorded and the booking stays cancelled",
  vendorPay === "cancelled" &&
    paymentState("cs_vendor_paid_after_cancel") === `cancelled 3300 stripe ${vendorCancel} paid` &&
    bookingState(vendorCancel) === "cancelled vendor",
  `${vendorPay} ${paymentState("cs_vendor_paid_after_cancel")} ${bookingState(vendorCancel)}`,
);

const unknownCancel = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${unknownCancel}', '${vendor}', '2027-07-03 10:00+00', '2027-07-03 11:00+00', 'cancelled');
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values ('${unknownCancel}', 'held_unknown_cancel', 3100, 'paid', 'paystack', null);
`);
const unknownPay = allocate([unknownCancel], "held_unknown_cancel", 9999, "stripe", unknownCancel);
check(
  "historical cancellation with unknown reason records the payment and keeps original details",
  unknownPay === "cancelled" &&
    paymentState("held_unknown_cancel") === `cancelled 3100 paystack ${unknownCancel} paid` &&
    bookingState(unknownCancel) === "cancelled NULL",
  `${unknownPay} ${paymentState("held_unknown_cancel")} ${bookingState(unknownCancel)}`,
);

const underpayBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${underpayBooking}', '${vendor}', '2027-07-04 10:00+00', '2027-07-04 11:00+00', 'pending');
select public.record_unallocated_payment('${underpayBooking}'::uuid, 'held_underpay', 100, 'paystack');
`);
check(
  "underpayment is durably recorded without confirming the booking",
  paymentState("held_underpay") === `unallocated 100 paystack ${underpayBooking} paid` &&
    bookingState(underpayBooking) === "pending NULL" &&
    webhookStatus({
      ok: false,
      unallocated: true,
      fulfillmentStatus: "unallocated",
      error: "Paid amount does not cover the deposit.",
    }) === 200,
  `${paymentState("held_underpay")} ${bookingState(underpayBooking)}`,
);

const closedUnderpay = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${closedUnderpay}', '${vendor}', '2027-07-05 10:00+00', '2027-07-05 11:00+00', 'cancelled', 'customer');
select public.record_closed_payment('${closedUnderpay}'::uuid, 'held_closed_underpay', 50, 'paystack');
`);
check(
  "underpayment on a closed cancel is recorded as cancelled and does not revive the booking",
  paymentState("held_closed_underpay") === `cancelled 50 paystack ${closedUnderpay} paid` &&
    bookingState(closedUnderpay) === "cancelled customer",
  `${paymentState("held_closed_underpay")} ${bookingState(closedUnderpay)}`,
);

const allocatedThenCancel = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status)
values ('${allocatedThenCancel}', '${vendor}', '2027-07-06 10:00+00', '2027-07-06 11:00+00', 'pending');
`);
check(
  "allocated setup succeeds",
  allocate([allocatedThenCancel], "held_keep_allocated", 3400, "paystack", allocatedThenCancel) === "allocated",
);
must(`update bookings set status = 'cancelled', cancellation_reason = 'customer' where id = '${allocatedThenCancel}'`);
const allocatedRetry = allocate([allocatedThenCancel], "held_keep_allocated", 8800, "stripe", allocatedThenCancel);
const closedOnAllocated = must(`
  select public.record_closed_payment('${allocatedThenCancel}'::uuid, 'held_keep_allocated', 1, 'stripe')
`);
check(
  "allocated payment details stay allocated after a later cancel",
  allocatedRetry === "allocated" &&
    closedOnAllocated === "allocated" &&
    paymentState("held_keep_allocated") === `allocated 3400 paystack ${allocatedThenCancel} paid` &&
    bookingState(allocatedThenCancel) === "cancelled customer",
  `${allocatedRetry} ${closedOnAllocated} ${paymentState("held_keep_allocated")}`,
);

const refundBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${refundBooking}', '${vendor}', '2027-07-07 10:00+00', '2027-07-07 11:00+00', 'cancelled', 'customer');
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status, refund_reference, refunded_at)
values
  ('${refundBooking}', 'held_keep_refund_pending', 3500, 'paid', 'paystack', 'refund_pending', null, null),
  ('${refundBooking}', 'held_keep_refunded', 3500, 'paid', 'paystack', 'refunded', 'rf_keep', '2027-01-02 12:00:00+00'),
  ('${refundBooking}', 'held_keep_resolved', 3500, 'paid', 'paystack', 'resolved', null, null);
`);
const refundPendingRetry = allocate([refundBooking], "held_keep_refund_pending", 1, "stripe", refundBooking);
const refundedRetry = allocate([refundBooking], "held_keep_refunded", 1, "stripe", refundBooking);
const resolvedRetry = allocate([refundBooking], "held_keep_resolved", 1, "stripe", refundBooking);
check(
  "refund_pending, refunded, and resolved states are preserved",
  refundPendingRetry === "refund_pending" &&
    refundedRetry === "refunded" &&
    resolvedRetry === "resolved" &&
    paymentState("held_keep_refund_pending").startsWith("refund_pending 3500 paystack") &&
    paymentState("held_keep_refunded").startsWith("refunded 3500 paystack") &&
    paymentState("held_keep_resolved").startsWith("resolved 3500 paystack") &&
    bookingState(refundBooking) === "cancelled customer",
  `${refundPendingRetry} ${refundedRetry} ${resolvedRetry}`,
);

must(`select public.mark_unallocated_refund_pending('held_customer_paid_after_cancel', 'Refund requested')`);
check(
  "a cancelled payment can enter refund_pending without confirming the booking",
  paymentState("held_customer_paid_after_cancel").startsWith("refund_pending 3200 paystack") &&
    bookingState(customerCancel) === "cancelled customer",
  paymentState("held_customer_paid_after_cancel"),
);

const stripeRepeat = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${stripeRepeat}', '${vendor}', '2027-07-08 10:00+00', '2027-07-08 11:00+00', 'cancelled', 'customer');
`);
const stripeFirst = allocate([stripeRepeat], "cs_repeat_cancel", 3600, "stripe", stripeRepeat);
const stripeSecond = allocate([stripeRepeat], "cs_repeat_cancel", 9900, "paystack", stripeRepeat);
const stripeCount = must(`select count(*) from payments where stripe_id = 'cs_repeat_cancel'`);
check(
  "repeated Stripe delivery records one cancelled payment and keeps original details",
  stripeFirst === "cancelled" &&
    stripeSecond === "cancelled" &&
    stripeCount === "1" &&
    paymentState("cs_repeat_cancel") === `cancelled 3600 stripe ${stripeRepeat} paid` &&
    bookingState(stripeRepeat) === "cancelled customer",
  `${stripeFirst} ${stripeSecond} ${stripeCount} ${paymentState("cs_repeat_cancel")}`,
);

const paystackRepeat = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${paystackRepeat}', '${vendor}', '2027-07-09 10:00+00', '2027-07-09 11:00+00', 'cancelled', 'vendor');
`);
const paystackFirst = allocate([paystackRepeat], "held_repeat_cancel", 3700, "paystack", paystackRepeat);
const paystackSecond = allocate([paystackRepeat], "held_repeat_cancel", 3700, "paystack", paystackRepeat);
const paystackCount = must(`select count(*) from payments where stripe_id = 'held_repeat_cancel'`);
check(
  "repeated Paystack delivery records one cancelled payment",
  paystackFirst === "cancelled" &&
    paystackSecond === "cancelled" &&
    paystackCount === "1" &&
    paymentState("held_repeat_cancel") === `cancelled 3700 paystack ${paystackRepeat} paid` &&
    bookingState(paystackRepeat) === "cancelled vendor",
  `${paystackFirst} ${paystackSecond} ${paystackCount}`,
);

const concurrentBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason)
values ('${concurrentBooking}', '${vendor}', '2027-07-10 10:00+00', '2027-07-10 11:00+00', 'cancelled', 'customer');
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
        "held_stage31",
        "-v",
        "ON_ERROR_STOP=1",
        "-qAt",
        "-c",
        `select public.allocate_paid_bookings(array['${concurrentBooking}'::uuid], '${reference}', 3800, 'paystack', '${concurrentBooking}'::uuid);`,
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
  allocateOnce("held_concurrent_cancel"),
  allocateOnce("held_concurrent_cancel"),
  allocateOnce("held_concurrent_cancel"),
]);
const concurrentCount = must(`
  select count(*) || ' ' || min(fulfillment_status) || ' ' || min(amount_cents)
  from payments where stripe_id = 'held_concurrent_cancel'
`);
check(
  "concurrent delivery creates one cancelled payment and does not revive the booking",
  concurrent.every((item) => (item.stdout || "").trim() === "cancelled") &&
    concurrentCount === "1 cancelled 3800" &&
    bookingState(concurrentBooking) === "cancelled customer",
  `${concurrent.map((item) => (item.stdout || item.stderr || "").trim()).join(" | ")} ${concurrentCount}`,
);

const revive = allocate([customerCancel], "held_customer_paid_after_cancel", 3200, "paystack", customerCancel);
check(
  "a recorded cancelled payment does not revive the booking",
  revive === "refund_pending" && bookingState(customerCancel) === "cancelled customer",
  `${revive} ${bookingState(customerCancel)}`,
);

const missingAck = webhookStatus({
  ok: false,
  cancelled: true,
  fulfillmentStatus: null,
  error: "This booking was cancelled.",
});
const durableAck = webhookStatus({
  ok: false,
  cancelled: true,
  fulfillmentStatus: paymentState("held_repeat_cancel").split(" ")[0],
  error: "This booking was cancelled.",
});
check(
  "durable payment record is required before HTTP 200 acknowledgement",
  missingAck === 500 && durableAck === 200,
  `${missingAck} ${durableAck}`,
);

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage31"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.1 security checks passed");
