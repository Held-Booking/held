/**
 * Stage 3.2 orphan-payment and identity checks.
 * Invokes the real Stripe and Paystack webhook handlers against local PostgREST.
 * Does not call production.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:https";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { request as httpRequest } from "node:http";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration034 = join(root, "supabase/migrations/034_slot_holds.sql");
const migration035 = join(root, "supabase/migrations/035_paid_unallocated.sql");
const migration036 = join(root, "supabase/migrations/036_cancellation_safety.sql");
const migration037 = join(root, "supabase/migrations/037_closed_payment_record.sql");
const migration038 = join(root, "supabase/migrations/038_orphan_payment_identity.sql");
const migration039 = join(root, "supabase/migrations/039_global_payment_reference.sql");
const migration040 = join(root, "supabase/migrations/040_immutable_payment_amount.sql");

const PAYSTACK_SECRET = "sk_test_stage32_paystack_secret_key";
const STRIPE_SECRET = "sk_test_stage32_stripe_secret_key";
const STRIPE_WEBHOOK_SECRET = "whsec_stage32_test_secret";
const ANON_KEY = "stage32-anon-key-must-be-longer-than-20";
const SERVICE_KEY = "stage32-service-role-key-longer-than-20";

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage32") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage32") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage32") {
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

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage32"]);
must("create database held_stage32", "postgres");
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
    create role authenticator noinherit login password 'stage32';
  end if;
end $$;
alter role authenticator login password 'stage32';
grant service_role to authenticator;
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  series_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null,
  hold_until timestamptz,
  hold_token text,
  deposit_cents integer not null default 0,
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
  created_at timestamptz not null default now()
);
grant usage on schema public to service_role, anon, authenticated, authenticator;
grant select, insert, update, delete on public.payments to authenticated;
grant select on public.payments to anon;
`);

check("034 applies", psqlFile(migration034).status === 0, psqlFile(migration034).stderr);
check("035 applies", psqlFile(migration035).status === 0, psqlFile(migration035).stderr);
check("036 applies", psqlFile(migration036).status === 0, psqlFile(migration036).stderr);
check("037 applies", psqlFile(migration037).status === 0, psqlFile(migration037).stderr);
check("038 applies", psqlFile(migration038).status === 0, psqlFile(migration038).stderr);
check("038 can be applied again", psqlFile(migration038).status === 0, psqlFile(migration038).stderr);
check("039 applies", psqlFile(migration039).status === 0, psqlFile(migration039).stderr);
check("040 applies", psqlFile(migration040).status === 0, psqlFile(migration040).stderr);

must(`
grant select, insert, update on public.bookings to service_role;
grant select, insert, update on public.payments to service_role;
grant select, insert, update on public.orphan_payments to service_role;
grant usage on schema public to service_role;
`);

const priv = must(`
select has_table_privilege('anon', 'public.orphan_payments', 'select')
  || ' ' || has_table_privilege('authenticated', 'public.orphan_payments', 'select')
  || ' ' || has_function_privilege('anon', 'public.record_orphan_payment(text, text, integer, uuid, jsonb)', 'execute')
  || ' ' || has_function_privilege('authenticated', 'public.record_orphan_payment(text, text, integer, uuid, jsonb)', 'execute')
  || ' ' || has_function_privilege('service_role', 'public.record_orphan_payment(text, text, integer, uuid, jsonb)', 'execute')
`);
check(
  "orphan payments are inaccessible to anon and authenticated",
  priv === "false false false false true",
  priv,
);

const vendor = randomUUID();
const bookingA = randomUUID();
const bookingB = randomUUID();
const cancelledBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, cancellation_reason, deposit_cents)
values
  ('${bookingA}', '${vendor}', '2027-08-01 10:00+00', '2027-08-01 11:00+00', 'pending', null, 3000),
  ('${bookingB}', '${vendor}', '2027-08-02 10:00+00', '2027-08-02 11:00+00', 'pending', null, 3000),
  ('${cancelledBooking}', '${vendor}', '2027-08-03 10:00+00', '2027-08-03 11:00+00', 'cancelled', 'customer', 3000);
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status, refund_reference, refunded_at)
values
  ('${bookingA}', 'held_keep_allocated', 3000, 'paid', 'paystack', 'allocated', null, null),
  ('${bookingA}', 'held_keep_refund_pending', 3000, 'paid', 'paystack', 'refund_pending', null, null),
  ('${bookingA}', 'held_keep_refunded', 3000, 'paid', 'paystack', 'refunded', 'rf_keep', '2027-01-02 12:00:00+00'),
  ('${bookingA}', 'held_keep_resolved', 3000, 'paid', 'paystack', 'resolved', null, null),
  ('${bookingA}', 'held_identity_ref', 3100, 'paid', 'paystack', 'cancelled', null, null);
`);

function paymentState(reference) {
  return must(`
    select booking_id || ' ' || provider || ' ' || amount_cents || ' ' || coalesce(fulfillment_status, 'NULL')
    from payments where stripe_id = '${reference}'
  `);
}
function orphanState(reference) {
  return must(`
    select provider || ' ' || amount_cents || ' ' || coalesce(booking_id::text, 'NULL') || ' ' || reconciliation_status
    from orphan_payments where provider_reference = '${reference}'
  `);
}
function bookingStatus(id) {
  return must(`select status || ' ' || coalesce(cancellation_reason, 'NULL') from bookings where id = '${id}'`);
}

const mismatchBooking = psql(`
  select public.allocate_paid_bookings(array['${bookingB}'::uuid], 'held_identity_ref', 9999, 'paystack', '${bookingB}'::uuid)
`);
check(
  "same reference with a different booking ID is an integrity error",
  mismatchBooking.status !== 0 && /Payment identity mismatch/i.test(mismatchBooking.stderr) &&
    paymentState("held_identity_ref") === `${bookingA} paystack 3100 cancelled` &&
    bookingStatus(bookingB) === "pending NULL",
  `${mismatchBooking.stderr.trim()} ${paymentState("held_identity_ref")} ${bookingStatus(bookingB)}`,
);

const mismatchProvider = psql(`
  select public.record_closed_payment('${bookingA}'::uuid, 'held_identity_ref', 1, 'stripe')
`);
check(
  "same reference with a different provider is an integrity error",
  mismatchProvider.status !== 0 && /Payment identity mismatch/i.test(mismatchProvider.stderr) &&
    paymentState("held_identity_ref") === `${bookingA} paystack 3100 cancelled`,
  `${mismatchProvider.stderr.trim()} ${paymentState("held_identity_ref")}`,
);

const allocatedRetry = must(`
  select public.allocate_paid_bookings(array['${bookingA}'::uuid], 'held_keep_allocated', 3000, 'paystack', '${bookingA}'::uuid)
`);
const refundPendingRetry = must(`
  select public.allocate_paid_bookings(array['${bookingA}'::uuid], 'held_keep_refund_pending', 3000, 'paystack', '${bookingA}'::uuid)
`);
const refundedRetry = must(`
  select public.allocate_paid_bookings(array['${bookingA}'::uuid], 'held_keep_refunded', 3000, 'paystack', '${bookingA}'::uuid)
`);
const resolvedRetry = must(`
  select public.allocate_paid_bookings(array['${bookingA}'::uuid], 'held_keep_resolved', 3000, 'paystack', '${bookingA}'::uuid)
`);
check(
  "allocated, refund_pending, refunded, and resolved records remain unchanged",
  allocatedRetry === "allocated" &&
    refundPendingRetry === "refund_pending" &&
    refundedRetry === "refunded" &&
    resolvedRetry === "resolved" &&
    paymentState("held_keep_allocated") === `${bookingA} paystack 3000 allocated` &&
    paymentState("held_keep_refund_pending") === `${bookingA} paystack 3000 refund_pending` &&
    paymentState("held_keep_refunded") === `${bookingA} paystack 3000 refunded` &&
    paymentState("held_keep_resolved") === `${bookingA} paystack 3000 resolved`,
  `${allocatedRetry} ${refundPendingRetry} ${refundedRetry} ${resolvedRetry}`,
);

writeFileSync(
  "/tmp/held-stage32-postgrest.conf",
  `db-uri = "postgres://authenticator:stage32@127.0.0.1:5432/held_stage32"
db-schemas = "public"
db-anon-role = "service_role"
server-port = 54329
`,
);
const postgrest = spawn("/tmp/postgrest", ["/tmp/held-stage32-postgrest.conf"], {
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
  "req", "-x509", "-newkey", "rsa:2048", "-keyout", "/tmp/held-stage32-key.pem",
  "-out", "/tmp/held-stage32-cert.pem", "-days", "1", "-nodes",
  "-subj", "/CN=127.0.0.1",
]);

await waitForPort(54329);

const proxy = createServer(
  {
    key: readFileSync("/tmp/held-stage32-key.pem"),
    cert: readFileSync("/tmp/held-stage32-cert.pem"),
  },
  (req, res) => {
    const path = (req.url || "/").replace(/^\/rest\/v1/, "") || "/";
    const headers = { ...req.headers, host: "127.0.0.1:54329" };
    delete headers.authorization;
    delete headers.apikey;
    const upstream = httpRequest(
      { host: "127.0.0.1", port: 54329, path, method: req.method, headers },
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
await new Promise((resolve) => proxy.listen(54330, "127.0.0.1", resolve));

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://127.0.0.1:54330";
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

const paystackMissingMeta = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: { status: "success", amount: 4100, reference: "pstk_missing_meta" },
    }),
  ),
);
check(
  "Paystack successful charge with missing booking metadata is recorded before HTTP 200",
  paystackMissingMeta.status === 200 &&
    orphanState("pstk_missing_meta") === "paystack 4100 NULL open" &&
    bookingStatus(cancelledBooking) === "cancelled customer",
  `${paystackMissingMeta.status} ${JSON.stringify(paystackMissingMeta.body)} ${orphanState("pstk_missing_meta")}`,
);

const missingBookingId = randomUUID();
const paystackMissingRow = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 4200,
        reference: "pstk_missing_row",
        metadata: { booking_id: missingBookingId },
      },
    }),
  ),
);
check(
  "Paystack successful charge with a missing booking row is recorded as an orphan",
  paystackMissingRow.status === 200 &&
    orphanState("pstk_missing_row") === `paystack 4200 ${missingBookingId} open`,
  `${paystackMissingRow.status} ${JSON.stringify(paystackMissingRow.body)} ${orphanState("pstk_missing_row")}`,
);

const stripeMissingMeta = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_missing_meta",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_missing_meta",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 4300,
          metadata: {},
        },
      },
    }),
  ),
);
check(
  "Stripe successful payment with missing booking metadata is recorded before HTTP 200",
  stripeMissingMeta.status === 200 &&
    orphanState("cs_missing_meta") === "stripe 4300 NULL open",
  `${stripeMissingMeta.status} ${JSON.stringify(stripeMissingMeta.body)} ${orphanState("cs_missing_meta")}`,
);

const stripeMissingId = randomUUID();
const stripeMissingRow = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_missing_row",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_missing_row",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 4400,
          metadata: { booking_id: stripeMissingId },
        },
      },
    }),
  ),
);
check(
  "Stripe successful payment with a missing booking row is recorded as an orphan",
  stripeMissingRow.status === 200 &&
    orphanState("cs_missing_row") === `stripe 4400 ${stripeMissingId} open`,
  `${stripeMissingRow.status} ${JSON.stringify(stripeMissingRow.body)} ${orphanState("cs_missing_row")}`,
);

const repeatBody = {
  event: "charge.success",
  data: { status: "success", amount: 4500, reference: "pstk_repeat_orphan" },
};
const repeatFirst = await readJson(await paystackPost(paystackRequest(repeatBody)));
const repeatSecond = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: { status: "success", amount: 4500, reference: "pstk_repeat_orphan" },
    }),
  ),
);
const concurrent = await Promise.all([
  paystackPost(paystackRequest({
    event: "charge.success",
    data: { status: "success", amount: 4600, reference: "pstk_concurrent_orphan" },
  })).then(readJson),
  paystackPost(paystackRequest({
    event: "charge.success",
    data: { status: "success", amount: 4600, reference: "pstk_concurrent_orphan" },
  })).then(readJson),
  stripePost(stripeRequest({
    id: "evt_concurrent_orphan",
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_concurrent_orphan",
        object: "checkout.session",
        payment_status: "paid",
        amount_total: 4700,
        metadata: {},
      },
    },
  })).then(readJson),
  stripePost(stripeRequest({
    id: "evt_concurrent_orphan_2",
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_concurrent_orphan",
        object: "checkout.session",
        payment_status: "paid",
        amount_total: 4700,
        metadata: {},
      },
    },
  })).then(readJson),
]);
const repeatCount = must(`select count(*) from orphan_payments where provider_reference = 'pstk_repeat_orphan'`);
const concurrentPaystack = must(`select count(*) || ' ' || min(amount_cents) from orphan_payments where provider_reference = 'pstk_concurrent_orphan'`);
const concurrentStripe = must(`select count(*) || ' ' || min(amount_cents) from orphan_payments where provider_reference = 'cs_concurrent_orphan'`);
check(
  "repeated and concurrent orphan-payment webhooks keep one original record",
  repeatFirst.status === 200 &&
    repeatSecond.status === 200 &&
    repeatCount === "1" &&
    orphanState("pstk_repeat_orphan") === "paystack 4500 NULL open" &&
    concurrent.every((item) => item.status === 200) &&
    concurrentPaystack === "1 4600" &&
    concurrentStripe === "1 4700",
  `${repeatFirst.status} ${repeatSecond.status} ${repeatCount} ${concurrent.map((item) => item.status).join(",")} ${concurrentPaystack} ${concurrentStripe}`,
);

must(`
update bookings set status = 'cancelled', cancellation_reason = 'customer' where id = '${bookingA}';
`);
const identityWebhook = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 3100,
        reference: "held_identity_ref",
        metadata: { booking_id: bookingB },
      },
    }),
  ),
);
check(
  "webhook retry with the same reference and a different booking ID is not acknowledged",
  identityWebhook.status === 500 &&
    paymentState("held_identity_ref") === `${bookingA} paystack 3100 cancelled` &&
    bookingStatus(bookingB) === "pending NULL",
  `${identityWebhook.status} ${JSON.stringify(identityWebhook.body)} ${paymentState("held_identity_ref")}`,
);

const providerWebhook = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_identity_provider",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "held_identity_ref",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 3100,
          metadata: { booking_id: bookingA },
        },
      },
    }),
  ),
);
check(
  "webhook retry with the same reference and a different provider is not acknowledged",
  providerWebhook.status === 500 &&
    paymentState("held_identity_ref") === `${bookingA} paystack 3100 cancelled`,
  `${providerWebhook.status} ${JSON.stringify(providerWebhook.body)} ${paymentState("held_identity_ref")}`,
);

must(`
select public.record_orphan_payment('paystack', 'pstk_cancel_orphan', 4800, '${cancelledBooking}'::uuid, '{"reason":"booking_missing"}'::jsonb);
`);
check(
  "an orphan payment cannot revive or confirm a cancelled booking",
  bookingStatus(cancelledBooking) === "cancelled customer" &&
    orphanState("pstk_cancel_orphan") === `paystack 4800 ${cancelledBooking} open`,
  `${bookingStatus(cancelledBooking)} ${orphanState("pstk_cancel_orphan")}`,
);

const noRef = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: { status: "success", amount: 4900 },
    }),
  ),
);
check(
  "HTTP 200 is refused when a successful charge cannot be durably recorded",
  noRef.status === 500,
  `${noRef.status} ${JSON.stringify(noRef.body)}`,
);

proxy.close();
postgrest.kill("SIGTERM");
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage32"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.2 security checks passed");
