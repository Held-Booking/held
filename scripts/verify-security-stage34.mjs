/**
 * Stage 3.4 immutable payment-amount identity checks.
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
const migrations = [
  "034_slot_holds.sql",
  "035_paid_unallocated.sql",
  "036_cancellation_safety.sql",
  "037_closed_payment_record.sql",
  "038_orphan_payment_identity.sql",
  "039_global_payment_reference.sql",
  "040_immutable_payment_amount.sql",
].map((name) => join(root, "supabase/migrations", name));

const PAYSTACK_SECRET = "sk_test_stage34_paystack_secret_key";
const STRIPE_SECRET = "sk_test_stage34_stripe_secret_key";
const STRIPE_WEBHOOK_SECRET = "whsec_stage34_test_secret";
const ANON_KEY = "stage34-anon-key-must-be-longer-than-20";
const SERVICE_KEY = "stage34-service-role-key-longer-than-20";

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage34") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage34") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage34") {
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

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage34"]);
must("create database held_stage34", "postgres");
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
    create role authenticator noinherit login password 'stage34';
  end if;
end $$;
alter role authenticator login password 'stage34';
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

for (const file of migrations) {
  const applied = psqlFile(file);
  check(`${file.split("/").pop()} applies`, applied.status === 0, applied.stderr);
}
check(
  "040 can be applied again",
  psqlFile(migrations[migrations.length - 1]).status === 0,
  psqlFile(migrations[migrations.length - 1]).stderr,
);

must(`
grant select, insert, update on public.bookings to service_role;
grant select, insert, update on public.payments to service_role;
grant select, insert, update on public.orphan_payments to service_role;
grant select, insert on public.payment_reference_identity to service_role;
grant usage on schema public to service_role;
`);

const priv = must(`
select has_table_privilege('anon', 'public.payment_reference_identity', 'select')
  || ' ' || has_table_privilege('authenticated', 'public.payment_reference_identity', 'select')
  || ' ' || has_function_privilege('anon', 'public.assert_payment_amount_identity(text, integer)', 'execute')
  || ' ' || has_function_privilege('authenticated', 'public.assert_payment_amount_identity(text, integer)', 'execute')
  || ' ' || has_function_privilege('service_role', 'public.allocate_paid_bookings(uuid[], text, integer, text, uuid)', 'execute')
`);
check(
  "amount identity checks stay inaccessible to anon and authenticated",
  priv === "false false false false true",
  priv,
);

const vendor = randomUUID();
const bookingA = randomUUID();
const bookingB = randomUUID();
const bookingC = randomUUID();
const missingOrphanBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, deposit_cents)
values
  ('${bookingA}', '${vendor}', '2027-10-01 10:00+00', '2027-10-01 11:00+00', 'pending', 3000),
  ('${bookingB}', '${vendor}', '2027-10-02 10:00+00', '2027-10-02 11:00+00', 'pending', 3000),
  ('${bookingC}', '${vendor}', '2027-10-03 10:00+00', '2027-10-03 11:00+00', 'confirmed', 3000);
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values
  ('${bookingA}', 'held_amount_normal', 3100, 'paid', 'paystack', 'cancelled'),
  ('${bookingC}', 'held_amount_allocated', 3000, 'paid', 'paystack', 'allocated'),
  ('${bookingC}', 'held_amount_refund_pending', 3000, 'paid', 'stripe', 'refund_pending'),
  ('${bookingC}', 'held_amount_refunded', 3000, 'paid', 'paystack', 'refunded'),
  ('${bookingC}', 'held_amount_resolved', 3000, 'paid', 'paystack', 'resolved');
select public.record_orphan_payment('paystack', 'held_amount_orphan', 4200, '${missingOrphanBooking}'::uuid, '{"reason":"seed"}'::jsonb);
select public.record_orphan_payment('stripe', 'held_amount_orphan_stripe', 4400, null, '{"reason":"seed"}'::jsonb);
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
function identityAmount(reference) {
  return must(`select amount_cents from payment_reference_identity where provider_reference = '${reference}'`);
}

const normalDifferentAmount = psql(`
  select public.allocate_paid_bookings(array['${bookingA}'::uuid], 'held_amount_normal', 1, 'paystack', '${bookingA}'::uuid)
`);
const normalClosedDifferentAmount = psql(`
  select public.record_closed_payment('${bookingA}'::uuid, 'held_amount_normal', 99, 'paystack')
`);
const normalUnallocatedDifferentAmount = psql(`
  select public.record_unallocated_payment('${bookingA}'::uuid, 'held_amount_normal', 50, 'paystack')
`);
check(
  "existing normal payment reference with a different amount is rejected",
  normalDifferentAmount.status !== 0 &&
    /Payment identity mismatch/i.test(normalDifferentAmount.stderr) &&
    normalClosedDifferentAmount.status !== 0 &&
    /Payment identity mismatch/i.test(normalClosedDifferentAmount.stderr) &&
    normalUnallocatedDifferentAmount.status !== 0 &&
    /Payment identity mismatch/i.test(normalUnallocatedDifferentAmount.stderr) &&
    paymentState("held_amount_normal") === `${bookingA} paystack 3100 cancelled` &&
    identityAmount("held_amount_normal") === "3100",
  `${normalDifferentAmount.stderr.trim()} ${paymentState("held_amount_normal")}`,
);

const orphanDifferentAmount = psql(`
  select public.record_orphan_payment('paystack', 'held_amount_orphan', 1, '${missingOrphanBooking}'::uuid, '{"reason":"retry"}'::jsonb)
`);
check(
  "existing orphan reference with a different amount is rejected",
  orphanDifferentAmount.status !== 0 &&
    /Payment identity mismatch/i.test(orphanDifferentAmount.stderr) &&
    orphanState("held_amount_orphan") === `paystack 4200 ${missingOrphanBooking} open` &&
    identityAmount("held_amount_orphan") === "4200",
  `${orphanDifferentAmount.stderr.trim()} ${orphanState("held_amount_orphan")}`,
);

const directPaymentReuse = psql(`
  insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
  values ('${bookingA}'::uuid, 'held_amount_normal', 7, 'paid', 'paystack', 'unallocated')
`);
const directOrphanReuse = psql(`
  insert into orphan_payments (provider, provider_reference, amount_cents, booking_id, reconciliation_status)
  values ('paystack', 'held_amount_orphan', 8, '${missingOrphanBooking}'::uuid, 'open')
`);
check(
  "direct insert cannot reuse a reference with a different amount",
  directPaymentReuse.status !== 0 &&
    /Payment identity mismatch/i.test(directPaymentReuse.stderr) &&
    directOrphanReuse.status !== 0 &&
    /Payment identity mismatch/i.test(directOrphanReuse.stderr) &&
    paymentState("held_amount_normal") === `${bookingA} paystack 3100 cancelled` &&
    orphanState("held_amount_orphan") === `paystack 4200 ${missingOrphanBooking} open`,
  `${directPaymentReuse.stderr.trim()} ${directOrphanReuse.stderr.trim()}`,
);

function runConcurrent(sql) {
  return new Promise((resolve) => {
    const child = spawn(
      "sudo",
      ["-u", "postgres", "psql", "-d", "held_stage34", "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
      { encoding: "utf8" },
    );
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (status) => resolve({ status, stderr }));
  });
}

const concurrentRef = "held_amount_concurrent";
const concurrentResults = await Promise.all([
  runConcurrent(`
    insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
    values ('${bookingB}'::uuid, '${concurrentRef}', 5100, 'paid', 'paystack', 'unallocated')
  `),
  runConcurrent(`
    insert into orphan_payments (provider, provider_reference, amount_cents, booking_id, reconciliation_status)
    values ('stripe', '${concurrentRef}', 5200, null, 'open')
  `),
]);
const concurrentWins = concurrentResults.filter((item) => item.status === 0).length;
const concurrentLosses = concurrentResults.filter(
  (item) => item.status !== 0 && /Payment identity mismatch/i.test(item.stderr),
).length;
const concurrentPayment = psql(`select amount_cents from payments where stripe_id = '${concurrentRef}'`);
const concurrentOrphan = psql(`select amount_cents from orphan_payments where provider_reference = '${concurrentRef}'`);
const concurrentIdentity = identityAmount(concurrentRef);
const winnerAmount = (concurrentPayment.stdout || "").trim() || (concurrentOrphan.stdout || "").trim();
check(
  "concurrent normal and orphan claims with different amounts keep one original amount",
  concurrentWins === 1 &&
    concurrentLosses === 1 &&
    (winnerAmount === "5100" || winnerAmount === "5200") &&
    concurrentIdentity === winnerAmount &&
    !((concurrentPayment.stdout || "").trim() && (concurrentOrphan.stdout || "").trim()),
  `${concurrentResults.map((item) => `${item.status}:${item.stderr.trim()}`).join(" | ")} ${winnerAmount} ${concurrentIdentity}`,
);

const matchingNormal = must(`
  select public.record_closed_payment('${bookingA}'::uuid, 'held_amount_normal', 3100, 'paystack')
`);
const matchingOrphan = must(`
  select public.record_orphan_payment('paystack', 'held_amount_orphan', 4200, '${missingOrphanBooking}'::uuid, '{"reason":"retry"}'::jsonb)
`);
const allocatedRetry = must(`
  select public.allocate_paid_bookings(array['${bookingC}'::uuid], 'held_amount_allocated', 3000, 'paystack', '${bookingC}'::uuid)
`);
const refundPendingMismatch = psql(`
  select public.allocate_paid_bookings(array['${bookingC}'::uuid], 'held_amount_refund_pending', 1, 'stripe', '${bookingC}'::uuid)
`);
check(
  "matching retries preserve original amounts and terminal states",
  matchingNormal === "cancelled" &&
    matchingOrphan === "open" &&
    allocatedRetry === "allocated" &&
    refundPendingMismatch.status !== 0 &&
    /Payment identity mismatch/i.test(refundPendingMismatch.stderr) &&
    paymentState("held_amount_normal") === `${bookingA} paystack 3100 cancelled` &&
    paymentState("held_amount_allocated") === `${bookingC} paystack 3000 allocated` &&
    paymentState("held_amount_refund_pending") === `${bookingC} stripe 3000 refund_pending` &&
    paymentState("held_amount_refunded") === `${bookingC} paystack 3000 refunded` &&
    paymentState("held_amount_resolved") === `${bookingC} paystack 3000 resolved` &&
    orphanState("held_amount_orphan") === `paystack 4200 ${missingOrphanBooking} open`,
  `${matchingNormal} ${matchingOrphan} ${allocatedRetry} ${refundPendingMismatch.stderr.trim()}`,
);

writeFileSync(
  "/tmp/held-stage34-postgrest.conf",
  `db-uri = "postgres://authenticator:stage34@127.0.0.1:5432/held_stage34"
db-schemas = "public"
db-anon-role = "service_role"
server-port = 54333
`,
);
const postgrest = spawn("/tmp/postgrest", ["/tmp/held-stage34-postgrest.conf"], {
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
  "req", "-x509", "-newkey", "rsa:2048", "-keyout", "/tmp/held-stage34-key.pem",
  "-out", "/tmp/held-stage34-cert.pem", "-days", "1", "-nodes",
  "-subj", "/CN=127.0.0.1",
]);

await waitForPort(54333);

const proxy = createServer(
  {
    key: readFileSync("/tmp/held-stage34-key.pem"),
    cert: readFileSync("/tmp/held-stage34-cert.pem"),
  },
  (req, res) => {
    const path = (req.url || "/").replace(/^\/rest\/v1/, "") || "/";
    const headers = { ...req.headers, host: "127.0.0.1:54333" };
    delete headers.authorization;
    delete headers.apikey;
    const upstream = httpRequest(
      { host: "127.0.0.1", port: 54333, path, method: req.method, headers },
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
await new Promise((resolve) => proxy.listen(54334, "127.0.0.1", resolve));

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://127.0.0.1:54334";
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

const paystackAmountMismatch = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 1,
        reference: "held_amount_normal",
        metadata: { booking_id: bookingA },
      },
    }),
  ),
);
const paystackOrphanAmountMismatch = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 1,
        reference: "held_amount_orphan",
        metadata: { booking_id: missingOrphanBooking },
      },
    }),
  ),
);
check(
  "Paystack webhook with a different amount returns HTTP 500",
  paystackAmountMismatch.status === 500 &&
    paystackOrphanAmountMismatch.status === 500 &&
    paymentState("held_amount_normal") === `${bookingA} paystack 3100 cancelled` &&
    orphanState("held_amount_orphan") === `paystack 4200 ${missingOrphanBooking} open` &&
    bookingStatusSafe(bookingA) === "pending",
  `${paystackAmountMismatch.status} ${paystackOrphanAmountMismatch.status} ${paymentState("held_amount_normal")}`,
);

const stripeAmountMismatch = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_amount_mismatch",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "held_amount_refund_pending",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 1,
          metadata: { booking_id: bookingC },
        },
      },
    }),
  ),
);
const stripeOrphanAmountMismatch = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_orphan_amount_mismatch",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "held_amount_orphan_stripe",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 1,
          metadata: {},
        },
      },
    }),
  ),
);
check(
  "Stripe webhook with a different amount returns HTTP 500",
  stripeAmountMismatch.status === 500 &&
    stripeOrphanAmountMismatch.status === 500 &&
    paymentState("held_amount_refund_pending") === `${bookingC} stripe 3000 refund_pending` &&
    orphanState("held_amount_orphan_stripe") === "stripe 4400 NULL open",
  `${stripeAmountMismatch.status} ${JSON.stringify(stripeAmountMismatch.body)} ${stripeOrphanAmountMismatch.status}`,
);

const paystackMatch = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 3100,
        reference: "held_amount_normal",
        metadata: { booking_id: bookingA },
      },
    }),
  ),
);
const paystackOrphanMatch = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 4200,
        reference: "held_amount_orphan",
        metadata: { booking_id: missingOrphanBooking },
      },
    }),
  ),
);
const stripeMatch = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_amount_match",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "held_amount_refund_pending",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 3000,
          metadata: { booking_id: bookingC },
        },
      },
    }),
  ),
);
const stripeOrphanMatch = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_orphan_amount_match",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "held_amount_orphan_stripe",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 4400,
          metadata: {},
        },
      },
    }),
  ),
);
check(
  "matching retries still return HTTP 200 and keep original amounts",
  paystackMatch.status === 200 &&
    paystackOrphanMatch.status === 200 &&
    stripeMatch.status === 200 &&
    stripeOrphanMatch.status === 200 &&
    paymentState("held_amount_normal") === `${bookingA} paystack 3100 cancelled` &&
    paymentState("held_amount_refund_pending") === `${bookingC} stripe 3000 refund_pending` &&
    orphanState("held_amount_orphan") === `paystack 4200 ${missingOrphanBooking} open` &&
    orphanState("held_amount_orphan_stripe") === "stripe 4400 NULL open" &&
    bookingStatusSafe(bookingA) === "pending" &&
    bookingStatusSafe(bookingC) === "confirmed",
  `${paystackMatch.status} ${paystackOrphanMatch.status} ${stripeMatch.status} ${JSON.stringify(stripeMatch.body)} ${stripeOrphanMatch.status}`,
);

proxy.close();
postgrest.kill("SIGTERM");
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage34"]);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "alter role authenticator login password 'stage32'"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.4 security checks passed");

function bookingStatusSafe(id) {
  return must(`select status from bookings where id = '${id}'`);
}
