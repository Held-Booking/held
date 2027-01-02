/**
 * Stage 3.7 pending balance-payment finalization checks.
 * Invokes the real Paystack webhook handler against local PostgREST.
 * Stripe checkout has no balance webhook. Does not call production.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:https";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { request as httpRequest } from "node:http";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migrations = [
  "034_slot_holds.sql",
  "035_paid_unallocated.sql",
  "036_cancellation_safety.sql",
  "037_closed_payment_record.sql",
  "038_orphan_payment_identity.sql",
  "039_global_payment_reference.sql",
  "040_immutable_payment_amount.sql",
].map((name) => join(root, "supabase/migrations", name));
const migration040 = migrations[migrations.length - 1];

const PAYSTACK_SECRET = "sk_test_stage37_paystack_secret_key";
const STRIPE_SECRET = "sk_test_stage37_stripe_secret_key";
const STRIPE_WEBHOOK_SECRET = "whsec_stage37_test_secret";
const ANON_KEY = "stage37-anon-key-must-be-longer-than-20";
const SERVICE_KEY = "stage37-service-role-key-longer-than-20";
const BALANCE_CENTS = 7000;

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage37") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage37") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage37") {
  const result = psql(sql, db);
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "psql failed");
  return (result.stdout || "").trim();
}

if (spawnSync("pg_isready", { encoding: "utf8" }).status !== 0) {
  console.error("fail  local Postgres is not running");
  process.exit(1);
}
if (spawnSync("test", ["-x", "/tmp/postgrest"]).status !== 0) {
  console.error("fail  local PostgREST is not available");
  process.exit(1);
}

console.log(
  "note  Stripe checkout has no balance webhook path. Pending-balance coverage uses the Paystack webhook and shared fulfillBalance().",
);

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage37"]);
must("create database held_stage37", "postgres");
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
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator noinherit login password 'stage37';
  end if;
end $$;
alter role authenticator login password 'stage37';
grant service_role to authenticator;
create table public.profiles (
  id uuid primary key,
  plan_status text,
  plan_expires_at timestamptz,
  plan_tier text
);
create table public.services (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  name text not null default 'Cut',
  duration_min integer not null default 60,
  price_cents integer not null default 10000
);
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  service_id uuid references public.services (id),
  series_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null,
  hold_until timestamptz,
  hold_token text,
  deposit_cents integer not null default 0,
  balance_paid_at timestamptz,
  google_event_id text,
  created_at timestamptz not null default now()
);
create table public.payments (
  booking_id uuid not null,
  stripe_id text unique,
  amount_cents integer not null default 0,
  status text not null default 'pending',
  provider text not null default 'paystack',
  held_fee_cents integer,
  held_fee_percent integer,
  created_at timestamptz not null default now()
);
grant usage on schema public to service_role, anon, authenticated, authenticator;
grant select, insert, update, delete on public.payments to authenticated;
grant select on public.payments to anon;
`);

for (const file of migrations) {
  const applied = psqlFile(file);
  check(`${file.split("/").pop()} applies`, applied.status === 0, applied.stderr);
}

must(`
grant select, insert, update on public.bookings to service_role;
grant select, insert, update on public.payments to service_role;
grant select, insert, update on public.orphan_payments to service_role;
grant select, insert on public.payment_reference_identity to service_role;
grant select on public.services to service_role;
grant select on public.profiles to service_role;
grant usage on schema public to service_role;
`);

const vendor = randomUUID();
const serviceId = randomUUID();
const bookingPending = randomUUID();
const bookingPaid = randomUUID();
const bookingOther = randomUUID();
const bookingProvider = randomUUID();
const bookingUpdateFail = randomUUID();
const bookingConcurrent = randomUUID();
const bookingRefundPending = randomUUID();
const bookingRefunded = randomUUID();
const bookingResolved = randomUUID();
const bookingAllocated = randomUUID();
const bookingCancelledPay = randomUUID();
const bookingStripe = randomUUID();

must(`
insert into profiles (id, plan_status, plan_tier) values ('${vendor}', 'active', 'free');
insert into services (id, vendor_id, name, duration_min, price_cents)
values ('${serviceId}', '${vendor}', 'Cut', 60, 10000);
insert into bookings (id, vendor_id, service_id, starts_at, ends_at, status, deposit_cents, balance_paid_at)
values
  ('${bookingPending}', '${vendor}', '${serviceId}', '2028-01-01 10:00+00', '2028-01-01 11:00+00', 'confirmed', 3000, null),
  ('${bookingPaid}', '${vendor}', '${serviceId}', '2028-01-02 10:00+00', '2028-01-02 11:00+00', 'confirmed', 3000, now()),
  ('${bookingOther}', '${vendor}', '${serviceId}', '2028-01-03 10:00+00', '2028-01-03 11:00+00', 'confirmed', 3000, null),
  ('${bookingProvider}', '${vendor}', '${serviceId}', '2028-01-04 10:00+00', '2028-01-04 11:00+00', 'confirmed', 3000, null),
  ('${bookingUpdateFail}', '${vendor}', '${serviceId}', '2028-01-05 10:00+00', '2028-01-05 11:00+00', 'confirmed', 3000, null),
  ('${bookingConcurrent}', '${vendor}', '${serviceId}', '2028-01-06 10:00+00', '2028-01-06 11:00+00', 'confirmed', 3000, null),
  ('${bookingRefundPending}', '${vendor}', '${serviceId}', '2028-01-07 10:00+00', '2028-01-07 11:00+00', 'confirmed', 3000, null),
  ('${bookingRefunded}', '${vendor}', '${serviceId}', '2028-01-08 10:00+00', '2028-01-08 11:00+00', 'confirmed', 3000, null),
  ('${bookingResolved}', '${vendor}', '${serviceId}', '2028-01-09 10:00+00', '2028-01-09 11:00+00', 'confirmed', 3000, null),
  ('${bookingAllocated}', '${vendor}', '${serviceId}', '2028-01-10 10:00+00', '2028-01-10 11:00+00', 'confirmed', 3000, null),
  ('${bookingCancelledPay}', '${vendor}', '${serviceId}', '2028-01-11 10:00+00', '2028-01-11 11:00+00', 'confirmed', 3000, null),
  ('${bookingStripe}', '${vendor}', '${serviceId}', '2028-01-12 10:00+00', '2028-01-12 11:00+00', 'confirmed', 3000, null);
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values
  ('${bookingPending}', 'heldbal_pending_match', ${BALANCE_CENTS}, 'pending', 'paystack', null),
  ('${bookingPaid}', 'heldbal_paid_retry', ${BALANCE_CENTS}, 'paid', 'paystack', null),
  ('${bookingProvider}', 'heldbal_pending_stripe', ${BALANCE_CENTS}, 'pending', 'stripe', null),
  ('${bookingUpdateFail}', 'heldbal_pending_update_fail', ${BALANCE_CENTS}, 'pending', 'paystack', null),
  ('${bookingConcurrent}', 'heldbal_pending_concurrent', ${BALANCE_CENTS}, 'pending', 'paystack', null),
  ('${bookingRefundPending}', 'heldbal_refund_pending', ${BALANCE_CENTS}, 'paid', 'paystack', 'refund_pending'),
  ('${bookingRefunded}', 'heldbal_refunded', ${BALANCE_CENTS}, 'paid', 'paystack', 'refunded'),
  ('${bookingResolved}', 'heldbal_resolved', ${BALANCE_CENTS}, 'paid', 'paystack', 'resolved'),
  ('${bookingAllocated}', 'heldbal_allocated', ${BALANCE_CENTS}, 'paid', 'paystack', 'allocated'),
  ('${bookingCancelledPay}', 'heldbal_cancelled_pay', ${BALANCE_CENTS}, 'paid', 'paystack', 'cancelled'),
  ('${bookingStripe}', 'held_stage37_stripe_deposit', 3000, 'paid', 'stripe', 'allocated');
`);

function paymentState(reference) {
  return must(`
    select booking_id || ' ' || provider || ' ' || amount_cents || ' ' || coalesce(fulfillment_status, 'NULL') || ' ' || status
    from payments where stripe_id = '${reference}'
  `);
}
function paymentCount(reference) {
  return must(`select count(*) from payments where stripe_id = '${reference}'`);
}
function balancePaidAt(id) {
  return must(`select coalesce(balance_paid_at::text, 'NULL') from bookings where id = '${id}'`);
}
function bookingStatus(id) {
  return must(`select status from bookings where id = '${id}'`);
}
function identityState(reference) {
  return must(`
    select provider || ' ' || coalesce(booking_id::text, 'NULL') || ' ' || amount_cents || ' ' || record_kind
    from payment_reference_identity where provider_reference = '${reference}'
  `);
}
function reloadSchema() {
  must(`notify pgrst, 'reload schema'`);
}

writeFileSync(
  "/tmp/held-stage37-postgrest.conf",
  `db-uri = "postgres://authenticator:stage37@127.0.0.1:5432/held_stage37"
db-schemas = "public"
db-anon-role = "service_role"
server-port = 54339
`,
);
const postgrest = spawn("/tmp/postgrest", ["/tmp/held-stage37-postgrest.conf"], {
  stdio: ["ignore", "pipe", "pipe"],
});

function waitForPort(port, tries = 40) {
  return new Promise((resolve, reject) => {
    const attempt = (left) => {
      const req = httpRequest({ host: "127.0.0.1", port, path: "/", method: "GET" }, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", () => {
        if (left <= 0) reject(new Error(`port ${port} did not open`));
        else setTimeout(() => attempt(left - 1), 100);
      });
      req.end();
    };
    attempt(tries);
  });
}

spawnSync("openssl", [
  "req", "-x509", "-newkey", "rsa:2048", "-keyout", "/tmp/held-stage37-key.pem",
  "-out", "/tmp/held-stage37-cert.pem", "-days", "1", "-nodes",
  "-subj", "/CN=127.0.0.1",
]);

await waitForPort(54339);

const proxy = createServer(
  {
    key: readFileSync("/tmp/held-stage37-key.pem"),
    cert: readFileSync("/tmp/held-stage37-cert.pem"),
  },
  (req, res) => {
    const path = (req.url || "/").replace(/^\/rest\/v1/, "") || "/";
    const headers = { ...req.headers, host: "127.0.0.1:54339" };
    delete headers.authorization;
    delete headers.apikey;
    const upstream = httpRequest(
      { host: "127.0.0.1", port: 54339, path, method: req.method, headers },
      (up) => {
        res.writeHead(up.statusCode || 500, up.headers);
        up.pipe(res);
      },
    );
    upstream.on("error", () => {
      res.writeHead(502);
      res.end("proxy error");
    });
    req.pipe(upstream);
  },
);
await new Promise((resolve) => proxy.listen(54340, "127.0.0.1", resolve));

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://127.0.0.1:54340";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON_KEY;
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
process.env.PAYSTACK_SECRET_KEY = PAYSTACK_SECRET;
process.env.STRIPE_SECRET_KEY = STRIPE_SECRET;
process.env.STRIPE_WEBHOOK_SECRET = STRIPE_WEBHOOK_SECRET;

const { POST: paystackPost } = await import("../src/app/api/webhooks/paystack/route.ts");
const { POST: stripePost } = await import("../src/app/api/webhooks/stripe/route.ts");
const Stripe = (await import("stripe")).default;

function paystackRequest(body) {
  const raw = JSON.stringify(body);
  const signature = createHmac("sha512", PAYSTACK_SECRET).update(raw).digest("hex");
  return new Request("https://held.test/api/webhooks/paystack", {
    method: "POST",
    headers: { "x-paystack-signature": signature, "content-type": "application/json" },
    body: raw,
  });
}

function stripeRequest(event) {
  const raw = JSON.stringify(event);
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload: raw,
    secret: STRIPE_WEBHOOK_SECRET,
  });
  return new Request("https://held.test/api/webhooks/stripe", {
    method: "POST",
    headers: { "stripe-signature": signature, "content-type": "application/json" },
    body: raw,
  });
}

async function readJson(response) {
  return { status: response.status, body: await response.json() };
}

function acknowledged(result) {
  return result.status === 200 || result.body?.ok === true;
}

async function paystackBalance({ bookingId, reference, amount = BALANCE_CENTS }) {
  return readJson(
    await paystackPost(
      paystackRequest({
        event: "charge.success",
        data: {
          status: "success",
          amount,
          reference,
          metadata: {
            booking_id: bookingId,
            kind: "balance",
            charge_amount: BALANCE_CENTS,
          },
        },
      }),
    ),
  );
}

async function stripeDepositRetry(amount = 3000) {
  return readJson(
    await stripePost(
      stripeRequest({
        id: `evt_stage37_${amount}_${Date.now()}`,
        object: "event",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "held_stage37_stripe_deposit",
            object: "checkout.session",
            payment_status: "paid",
            amount_total: amount,
            metadata: { booking_id: bookingStripe },
          },
        },
      }),
    ),
  );
}

check(
  "seeded matching payment starts pending with fulfillment_status NULL",
  paymentState("heldbal_pending_match") === `${bookingPending} paystack ${BALANCE_CENTS} NULL pending` &&
    balancePaidAt(bookingPending) === "NULL",
  `${paymentState("heldbal_pending_match")} ${balancePaidAt(bookingPending)}`,
);

const pendingPay = await paystackBalance({
  bookingId: bookingPending,
  reference: "heldbal_pending_match",
});
check(
  "successful webhook finalizes a matching pending payment before balance_paid_at is set",
  pendingPay.status === 200 &&
    pendingPay.body?.ok === true &&
    paymentState("heldbal_pending_match") === `${bookingPending} paystack ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_pending_match") === `paystack ${bookingPending} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingPending) !== "NULL" &&
    bookingStatus(bookingPending) === "confirmed",
  `${pendingPay.status} ${JSON.stringify(pendingPay.body)} ${paymentState("heldbal_pending_match")} ${balancePaidAt(bookingPending)}`,
);

const pendingPaidAt = balancePaidAt(bookingPending);
const paidRetry = await paystackBalance({
  bookingId: bookingPending,
  reference: "heldbal_pending_match",
});
const existingPaidRetry = await paystackBalance({
  bookingId: bookingPaid,
  reference: "heldbal_paid_retry",
});
check(
  "matching paid retry remains idempotent",
  paidRetry.status === 200 &&
    paidRetry.body?.ok === true &&
    existingPaidRetry.status === 200 &&
    existingPaidRetry.body?.ok === true &&
    paymentState("heldbal_pending_match") === `${bookingPending} paystack ${BALANCE_CENTS} NULL paid` &&
    paymentState("heldbal_paid_retry") === `${bookingPaid} paystack ${BALANCE_CENTS} NULL paid` &&
    balancePaidAt(bookingPending) === pendingPaidAt &&
    balancePaidAt(bookingPaid) !== "NULL",
  `${paidRetry.status} ${JSON.stringify(paidRetry.body)} ${existingPaidRetry.status} ${JSON.stringify(existingPaidRetry.body)}`,
);

const amountMismatch = await paystackBalance({
  bookingId: bookingPending,
  reference: "heldbal_pending_match",
  amount: 1,
});
const bookingMismatch = await paystackBalance({
  bookingId: bookingOther,
  reference: "heldbal_pending_match",
});
const providerMismatch = await paystackBalance({
  bookingId: bookingProvider,
  reference: "heldbal_pending_stripe",
});
check(
  "different booking, provider, or amount remains rejected",
  amountMismatch.status === 500 &&
    bookingMismatch.status === 500 &&
    providerMismatch.status === 500 &&
    !acknowledged(amountMismatch) &&
    !acknowledged(bookingMismatch) &&
    !acknowledged(providerMismatch) &&
    paymentState("heldbal_pending_match") === `${bookingPending} paystack ${BALANCE_CENTS} NULL paid` &&
    paymentState("heldbal_pending_stripe") === `${bookingProvider} stripe ${BALANCE_CENTS} NULL pending` &&
    identityState("heldbal_pending_match") === `paystack ${bookingPending} ${BALANCE_CENTS} payment` &&
    identityState("heldbal_pending_stripe") === `stripe ${bookingProvider} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingPending) === pendingPaidAt &&
    balancePaidAt(bookingOther) === "NULL" &&
    balancePaidAt(bookingProvider) === "NULL",
  `${amountMismatch.status} ${bookingMismatch.status} ${providerMismatch.status} ${paymentState("heldbal_pending_stripe")} ${balancePaidAt(bookingProvider)}`,
);

const refundPendingRetry = await paystackBalance({
  bookingId: bookingRefundPending,
  reference: "heldbal_refund_pending",
});
const refundedRetry = await paystackBalance({
  bookingId: bookingRefunded,
  reference: "heldbal_refunded",
});
const resolvedRetry = await paystackBalance({
  bookingId: bookingResolved,
  reference: "heldbal_resolved",
});
const allocatedRetry = await paystackBalance({
  bookingId: bookingAllocated,
  reference: "heldbal_allocated",
});
const cancelledPayRetry = await paystackBalance({
  bookingId: bookingCancelledPay,
  reference: "heldbal_cancelled_pay",
});
check(
  "existing refunded, refund_pending, and other protected records remain unchanged",
  refundPendingRetry.status === 200 &&
    refundedRetry.status === 200 &&
    resolvedRetry.status === 200 &&
    allocatedRetry.status === 200 &&
    cancelledPayRetry.status === 200 &&
    refundPendingRetry.body?.unchanged === true &&
    refundedRetry.body?.unchanged === true &&
    resolvedRetry.body?.unchanged === true &&
    allocatedRetry.body?.unchanged === true &&
    cancelledPayRetry.body?.unchanged === true &&
    paymentState("heldbal_refund_pending") === `${bookingRefundPending} paystack ${BALANCE_CENTS} refund_pending paid` &&
    paymentState("heldbal_refunded") === `${bookingRefunded} paystack ${BALANCE_CENTS} refunded paid` &&
    paymentState("heldbal_resolved") === `${bookingResolved} paystack ${BALANCE_CENTS} resolved paid` &&
    paymentState("heldbal_allocated") === `${bookingAllocated} paystack ${BALANCE_CENTS} allocated paid` &&
    paymentState("heldbal_cancelled_pay") === `${bookingCancelledPay} paystack ${BALANCE_CENTS} cancelled paid` &&
    balancePaidAt(bookingRefundPending) === "NULL" &&
    balancePaidAt(bookingRefunded) === "NULL" &&
    balancePaidAt(bookingResolved) === "NULL" &&
    balancePaidAt(bookingAllocated) === "NULL" &&
    balancePaidAt(bookingCancelledPay) === "NULL",
  `${refundPendingRetry.status} ${refundedRetry.status} ${resolvedRetry.status} ${allocatedRetry.status} ${cancelledPayRetry.status}`,
);

must(`revoke update on public.payments from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const updateFail = await paystackBalance({
  bookingId: bookingUpdateFail,
  reference: "heldbal_pending_update_fail",
});
check(
  "failed payment-state update leaves balance_paid_at NULL",
  updateFail.status === 500 &&
    !acknowledged(updateFail) &&
    paymentState("heldbal_pending_update_fail") === `${bookingUpdateFail} paystack ${BALANCE_CENTS} NULL pending` &&
    identityState("heldbal_pending_update_fail") === `paystack ${bookingUpdateFail} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingUpdateFail) === "NULL" &&
    bookingStatus(bookingUpdateFail) === "confirmed",
  `${updateFail.status} ${JSON.stringify(updateFail.body)} ${paymentState("heldbal_pending_update_fail")} ${balancePaidAt(bookingUpdateFail)}`,
);
must(`grant update on public.payments to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`drop function public.assert_payment_amount_identity(text, integer)`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const missingPaystack = await paystackBalance({
  bookingId: bookingPending,
  reference: "heldbal_pending_match",
});
const missingStripe = await stripeDepositRetry();
check(
  "missing amount assertion still returns HTTP 500",
  missingPaystack.status === 500 &&
    missingStripe.status === 500 &&
    !acknowledged(missingPaystack) &&
    !acknowledged(missingStripe) &&
    paymentState("heldbal_pending_match") === `${bookingPending} paystack ${BALANCE_CENTS} NULL paid` &&
    paymentState("held_stage37_stripe_deposit") === `${bookingStripe} stripe 3000 allocated paid` &&
    balancePaidAt(bookingPending) === pendingPaidAt,
  `${missingPaystack.status} ${JSON.stringify(missingPaystack.body)} ${missingStripe.status} ${JSON.stringify(missingStripe.body)}`,
);

check("040 restores the amount assertion", psqlFile(migration040).status === 0, psqlFile(migration040).stderr);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`revoke execute on function public.assert_payment_amount_identity(text, integer) from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const deniedPaystack = await paystackBalance({
  bookingId: bookingPending,
  reference: "heldbal_pending_match",
});
const deniedStripe = await stripeDepositRetry();
check(
  "permission denial still returns HTTP 500",
  deniedPaystack.status === 500 &&
    deniedStripe.status === 500 &&
    !acknowledged(deniedPaystack) &&
    !acknowledged(deniedStripe) &&
    paymentState("heldbal_pending_match") === `${bookingPending} paystack ${BALANCE_CENTS} NULL paid` &&
    paymentState("held_stage37_stripe_deposit") === `${bookingStripe} stripe 3000 allocated paid`,
  `${deniedPaystack.status} ${JSON.stringify(deniedPaystack.body)} ${deniedStripe.status} ${JSON.stringify(deniedStripe.body)}`,
);

must(`grant execute on function public.assert_payment_amount_identity(text, integer) to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const concurrent = await Promise.all([
  paystackBalance({
    bookingId: bookingConcurrent,
    reference: "heldbal_pending_concurrent",
  }),
  paystackBalance({
    bookingId: bookingConcurrent,
    reference: "heldbal_pending_concurrent",
  }),
]);
check(
  "concurrent matching deliveries do not create inconsistent payment or booking states",
  concurrent.every((result) => result.status === 200 && result.body?.ok === true) &&
    paymentCount("heldbal_pending_concurrent") === "1" &&
    paymentState("heldbal_pending_concurrent") === `${bookingConcurrent} paystack ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_pending_concurrent") === `paystack ${bookingConcurrent} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingConcurrent) !== "NULL" &&
    bookingStatus(bookingConcurrent) === "confirmed",
  `${JSON.stringify(concurrent)} ${paymentState("heldbal_pending_concurrent")} ${balancePaidAt(bookingConcurrent)}`,
);

const restoredRetry = await paystackBalance({
  bookingId: bookingPending,
  reference: "heldbal_pending_match",
});
check(
  "matching retries still work when migration 040 is installed",
  restoredRetry.status === 200 &&
    restoredRetry.body?.ok === true &&
    paymentState("heldbal_pending_match") === `${bookingPending} paystack ${BALANCE_CENTS} NULL paid` &&
    balancePaidAt(bookingPending) === pendingPaidAt,
  `${restoredRetry.status} ${JSON.stringify(restoredRetry.body)}`,
);

proxy.close();
postgrest.kill("SIGTERM");
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage37"]);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "alter role authenticator login password 'stage32'"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.7 security checks passed");
