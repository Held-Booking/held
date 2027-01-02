/**
 * Stage 3.3 global payment-reference identity checks.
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

const PAYSTACK_SECRET = "sk_test_stage33_paystack_secret_key";
const STRIPE_SECRET = "sk_test_stage33_stripe_secret_key";
const STRIPE_WEBHOOK_SECRET = "whsec_stage33_test_secret";
const ANON_KEY = "stage33-anon-key-must-be-longer-than-20";
const SERVICE_KEY = "stage33-service-role-key-longer-than-20";

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage33") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage33") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage33") {
  const result = psql(sql, db);
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "psql failed");
  return (result.stdout || "").trim();
}

function bootstrap(db) {
  spawnSync("sudo", ["-u", "postgres", "psql", "-c", `drop database if exists ${db}`]);
  must(`create database ${db}`, "postgres");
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
    create role authenticator noinherit login password 'stage33';
  end if;
end $$;
alter role authenticator login password 'stage33';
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
`, db);
}

if (spawnSync("pg_isready", { encoding: "utf8" }).status !== 0) {
  console.error("fail  local Postgres is not running");
  process.exit(1);
}
if (spawnSync("test", ["-x", "/tmp/postgrest"]).status !== 0) {
  console.error("fail  local PostgREST is not available");
  process.exit(1);
}

bootstrap("held_stage33_overlap");
check("overlap 034 applies", psqlFile(migration034, "held_stage33_overlap").status === 0);
check("overlap 035 applies", psqlFile(migration035, "held_stage33_overlap").status === 0);
check("overlap 036 applies", psqlFile(migration036, "held_stage33_overlap").status === 0);
check("overlap 037 applies", psqlFile(migration037, "held_stage33_overlap").status === 0);
check("overlap 038 applies", psqlFile(migration038, "held_stage33_overlap").status === 0);
const overlapBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, deposit_cents)
values ('${overlapBooking}', '${randomUUID()}', '2027-09-01 10:00+00', '2027-09-01 11:00+00', 'pending', 3000);
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values ('${overlapBooking}', 'held_overlap_ref', 3000, 'paid', 'paystack', 'allocated');
insert into orphan_payments (provider, provider_reference, amount_cents, booking_id, reconciliation_status)
values ('stripe', 'held_overlap_ref', 1, null, 'open');
`, "held_stage33_overlap");
const overlapApply = psqlFile(migration039, "held_stage33_overlap");
check(
  "039 refuses a reference that already exists in both payment tables",
  overlapApply.status !== 0 && /Payment identity mismatch/i.test(overlapApply.stderr),
  overlapApply.stderr.trim(),
);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage33_overlap"]);

bootstrap("held_stage33");
check("034 applies", psqlFile(migration034).status === 0, psqlFile(migration034).stderr);
check("035 applies", psqlFile(migration035).status === 0, psqlFile(migration035).stderr);
check("036 applies", psqlFile(migration036).status === 0, psqlFile(migration036).stderr);
check("037 applies", psqlFile(migration037).status === 0, psqlFile(migration037).stderr);
check("038 applies", psqlFile(migration038).status === 0, psqlFile(migration038).stderr);
check("039 applies", psqlFile(migration039).status === 0, psqlFile(migration039).stderr);
check("039 can be applied again", psqlFile(migration039).status === 0, psqlFile(migration039).stderr);
check("040 applies", psqlFile(migration040).status === 0, psqlFile(migration040).stderr);
check("040 can be applied again", psqlFile(migration040).status === 0, psqlFile(migration040).stderr);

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
  || ' ' || has_table_privilege('anon', 'public.orphan_payments', 'select')
  || ' ' || has_table_privilege('authenticated', 'public.orphan_payments', 'select')
  || ' ' || has_function_privilege('anon', 'public.record_orphan_payment(text, text, integer, uuid, jsonb)', 'execute')
  || ' ' || has_function_privilege('authenticated', 'public.allocate_paid_bookings(uuid[], text, integer, text, uuid)', 'execute')
  || ' ' || has_function_privilege('service_role', 'public.record_orphan_payment(text, text, integer, uuid, jsonb)', 'execute')
`);
check(
  "payment identity records stay inaccessible to anon and authenticated",
  priv === "false false false false false false true",
  priv,
);

const vendor = randomUUID();
const bookingA = randomUUID();
const bookingB = randomUUID();
const bookingC = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, deposit_cents)
values
  ('${bookingA}', '${vendor}', '2027-09-02 10:00+00', '2027-09-02 11:00+00', 'pending', 3000),
  ('${bookingB}', '${vendor}', '2027-09-03 10:00+00', '2027-09-03 11:00+00', 'pending', 3000),
  ('${bookingC}', '${vendor}', '2027-09-04 10:00+00', '2027-09-04 11:00+00', 'confirmed', 3000);
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values
  ('${bookingA}', 'held_normal_ref', 3100, 'paid', 'paystack', 'cancelled'),
  ('${bookingC}', 'held_keep_allocated', 3000, 'paid', 'paystack', 'allocated'),
  ('${bookingC}', 'held_keep_refund_pending', 3000, 'paid', 'paystack', 'refund_pending'),
  ('${bookingC}', 'held_keep_refunded', 3000, 'paid', 'paystack', 'refunded'),
  ('${bookingC}', 'held_keep_resolved', 3000, 'paid', 'paystack', 'resolved');
select public.record_orphan_payment('paystack', 'held_orphan_ref', 4200, '${bookingA}'::uuid, '{"reason":"seed"}'::jsonb);
select public.record_orphan_payment('paystack', 'held_orphan_refunded', 4300, '${bookingA}'::uuid, '{"reason":"seed"}'::jsonb);
update orphan_payments set reconciliation_status = 'refunded' where provider_reference = 'held_orphan_refunded';
select public.record_orphan_payment('stripe', 'held_orphan_resolved', 4400, null, '{"reason":"seed"}'::jsonb);
select public.resolve_orphan_payment('held_orphan_resolved', 'settled in test');
select public.record_orphan_payment('paystack', 'held_orphan_retry', 4500, '${randomUUID()}'::uuid, '{"reason":"seed"}'::jsonb);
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
function identityState(reference) {
  return must(`
    select record_kind || ' ' || provider || ' ' || coalesce(booking_id::text, 'NULL') || ' ' || amount_cents
    from payment_reference_identity where provider_reference = '${reference}'
  `);
}
function bookingStatus(id) {
  return must(`select status from bookings where id = '${id}'`);
}
function referenceCount(reference) {
  return must(`
    select
      (select count(*) from payments where stripe_id = '${reference}')
      || ' ' ||
      (select count(*) from orphan_payments where provider_reference = '${reference}')
      || ' ' ||
      (select count(*) from payment_reference_identity where provider_reference = '${reference}')
  `);
}

const normalAsOrphanBooking = psql(`
  select public.record_orphan_payment('paystack', 'held_normal_ref', 1, '${bookingB}'::uuid, '{"reason":"conflict"}'::jsonb)
`);
check(
  "existing normal payment reference presented as an orphan with a different booking ID is rejected",
  normalAsOrphanBooking.status !== 0 &&
    /Payment identity mismatch/i.test(normalAsOrphanBooking.stderr) &&
    paymentState("held_normal_ref") === `${bookingA} paystack 3100 cancelled` &&
    referenceCount("held_normal_ref") === "1 0 1",
  `${normalAsOrphanBooking.stderr.trim()} ${referenceCount("held_normal_ref")}`,
);

const normalAsOrphanProvider = psql(`
  select public.record_orphan_payment('stripe', 'held_normal_ref', 1, '${bookingA}'::uuid, '{"reason":"conflict"}'::jsonb)
`);
check(
  "existing normal payment reference presented as an orphan with a different provider is rejected",
  normalAsOrphanProvider.status !== 0 &&
    /Payment identity mismatch/i.test(normalAsOrphanProvider.stderr) &&
    paymentState("held_normal_ref") === `${bookingA} paystack 3100 cancelled` &&
    referenceCount("held_normal_ref") === "1 0 1",
  `${normalAsOrphanProvider.stderr.trim()} ${paymentState("held_normal_ref")}`,
);

const orphanAsNormal = psql(`
  select public.allocate_paid_bookings(array['${bookingB}'::uuid], 'held_orphan_ref', 4200, 'paystack', '${bookingB}'::uuid)
`);
check(
  "existing orphan reference presented as a normal payment is rejected",
  orphanAsNormal.status !== 0 &&
    /Payment identity mismatch/i.test(orphanAsNormal.stderr) &&
    orphanState("held_orphan_ref") === `paystack 4200 ${bookingA} open` &&
    bookingStatus(bookingB) === "pending" &&
    referenceCount("held_orphan_ref") === "0 1 1",
  `${orphanAsNormal.stderr.trim()} ${bookingStatus(bookingB)} ${referenceCount("held_orphan_ref")}`,
);

const orphanDifferentBooking = psql(`
  select public.record_orphan_payment('paystack', 'held_orphan_ref', 1, '${bookingB}'::uuid, '{"reason":"conflict"}'::jsonb)
`);
const orphanAllocateOtherBooking = psql(`
  select public.record_closed_payment('${bookingB}'::uuid, 'held_orphan_ref', 1, 'paystack')
`);
check(
  "existing orphan reference presented for a different booking is rejected",
  orphanDifferentBooking.status !== 0 &&
    /Payment identity mismatch/i.test(orphanDifferentBooking.stderr) &&
    orphanAllocateOtherBooking.status !== 0 &&
    /Payment identity mismatch/i.test(orphanAllocateOtherBooking.stderr) &&
    orphanState("held_orphan_ref") === `paystack 4200 ${bookingA} open` &&
    referenceCount("held_orphan_ref") === "0 1 1",
  `${orphanDifferentBooking.stderr.trim()} ${orphanAllocateOtherBooking.stderr.trim()}`,
);

const orphanDifferentProvider = psql(`
  select public.record_orphan_payment('stripe', 'held_orphan_ref', 1, '${bookingA}'::uuid, '{"reason":"conflict"}'::jsonb)
`);
const orphanUnallocatedProvider = psql(`
  select public.record_unallocated_payment('${bookingB}'::uuid, 'held_orphan_ref', 1, 'stripe')
`);
check(
  "existing orphan reference presented by a different provider is rejected",
  orphanDifferentProvider.status !== 0 &&
    /Payment identity mismatch/i.test(orphanDifferentProvider.stderr) &&
    orphanUnallocatedProvider.status !== 0 &&
    /Payment identity mismatch/i.test(orphanUnallocatedProvider.stderr) &&
    orphanState("held_orphan_ref") === `paystack 4200 ${bookingA} open` &&
    identityState("held_orphan_ref") === `orphan paystack ${bookingA} 4200`,
  `${orphanDifferentProvider.stderr.trim()} ${orphanUnallocatedProvider.stderr.trim()}`,
);

const directOrphan = psql(`
  insert into orphan_payments (provider, provider_reference, amount_cents, booking_id, reconciliation_status)
  values ('paystack', 'held_normal_ref', 9, '${bookingB}'::uuid, 'open')
`);
const directPayment = psql(`
  insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
  values ('${bookingB}'::uuid, 'held_orphan_ref', 9, 'paid', 'paystack', 'unallocated')
`);
check(
  "direct inserts cannot place one reference in both payment tables",
  directOrphan.status !== 0 &&
    /Payment identity mismatch/i.test(directOrphan.stderr) &&
    directPayment.status !== 0 &&
    /Payment identity mismatch/i.test(directPayment.stderr) &&
    referenceCount("held_normal_ref") === "1 0 1" &&
    referenceCount("held_orphan_ref") === "0 1 1",
  `${directOrphan.stderr.trim()} ${directPayment.stderr.trim()}`,
);

function runConcurrent(sql) {
  return new Promise((resolve) => {
    const child = spawn(
      "sudo",
      ["-u", "postgres", "psql", "-d", "held_stage33", "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
      { encoding: "utf8" },
    );
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (status) => resolve({ status, stderr }));
  });
}

const concurrentRef = "held_concurrent_ref";
const concurrentResults = await Promise.all([
  runConcurrent(`
    insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
    values ('${bookingB}'::uuid, '${concurrentRef}', 5100, 'paid', 'paystack', 'unallocated')
  `),
  runConcurrent(`
    insert into orphan_payments (provider, provider_reference, amount_cents, booking_id, reconciliation_status)
    values ('stripe', '${concurrentRef}', 5200, '${bookingA}'::uuid, 'open')
  `),
]);
const concurrentWins = concurrentResults.filter((item) => item.status === 0).length;
const concurrentLosses = concurrentResults.filter(
  (item) => item.status !== 0 && /Payment identity mismatch/i.test(item.stderr),
).length;
const concurrentCounts = referenceCount(concurrentRef);
check(
  "concurrent normal-payment and orphan-payment writes keep one canonical record",
  concurrentWins === 1 &&
    concurrentLosses === 1 &&
    (concurrentCounts === "1 0 1" || concurrentCounts === "0 1 1"),
  `${concurrentResults.map((item) => `${item.status}:${item.stderr.trim()}`).join(" | ")} ${concurrentCounts}`,
);

const matchingOrphan = must(`
  select public.record_orphan_payment('paystack', 'held_orphan_ref', 4200, '${bookingA}'::uuid, '{"reason":"retry"}'::jsonb)
`);
const matchingPayment = must(`
  select public.allocate_paid_bookings(array['${bookingC}'::uuid], 'held_keep_allocated', 3000, 'paystack', '${bookingC}'::uuid)
`);
check(
  "matching retries preserve the original amount, provider, booking ID, and status",
  matchingOrphan === "open" &&
    matchingPayment === "allocated" &&
    orphanState("held_orphan_ref") === `paystack 4200 ${bookingA} open` &&
    paymentState("held_keep_allocated") === `${bookingC} paystack 3000 allocated` &&
    identityState("held_orphan_ref") === `orphan paystack ${bookingA} 4200`,
  `${matchingOrphan} ${matchingPayment} ${orphanState("held_orphan_ref")} ${paymentState("held_keep_allocated")}`,
);

const refundedOrphanRetry = psql(`
  select public.record_orphan_payment('stripe', 'held_orphan_refunded', 1, '${bookingB}'::uuid, null)
`);
const resolvedOrphanRetry = must(`
  select public.record_orphan_payment('stripe', 'held_orphan_resolved', 4400, null, null)
`);
const allocatedRetry = must(`
  select public.allocate_paid_bookings(array['${bookingC}'::uuid], 'held_keep_allocated', 3000, 'paystack', '${bookingC}'::uuid)
`);
const refundPendingRetry = must(`
  select public.allocate_paid_bookings(array['${bookingC}'::uuid], 'held_keep_refund_pending', 3000, 'paystack', '${bookingC}'::uuid)
`);
const refundedRetry = must(`
  select public.allocate_paid_bookings(array['${bookingC}'::uuid], 'held_keep_refunded', 3000, 'paystack', '${bookingC}'::uuid)
`);
const resolvedRetry = must(`
  select public.allocate_paid_bookings(array['${bookingC}'::uuid], 'held_keep_resolved', 3000, 'paystack', '${bookingC}'::uuid)
`);
const cancelledRetry = must(`
  select public.record_closed_payment('${bookingA}'::uuid, 'held_normal_ref', 3100, 'paystack')
`);
check(
  "allocated, cancelled, refund_pending, refunded, and resolved states stay unchanged",
  refundedOrphanRetry.status !== 0 &&
    /Payment identity mismatch/i.test(refundedOrphanRetry.stderr) &&
    resolvedOrphanRetry === "resolved" &&
    allocatedRetry === "allocated" &&
    refundPendingRetry === "refund_pending" &&
    refundedRetry === "refunded" &&
    resolvedRetry === "resolved" &&
    cancelledRetry === "cancelled" &&
    orphanState("held_orphan_refunded") === `paystack 4300 ${bookingA} refunded` &&
    orphanState("held_orphan_resolved") === "stripe 4400 NULL resolved" &&
    paymentState("held_keep_allocated") === `${bookingC} paystack 3000 allocated` &&
    paymentState("held_keep_refund_pending") === `${bookingC} paystack 3000 refund_pending` &&
    paymentState("held_keep_refunded") === `${bookingC} paystack 3000 refunded` &&
    paymentState("held_keep_resolved") === `${bookingC} paystack 3000 resolved` &&
    paymentState("held_normal_ref") === `${bookingA} paystack 3100 cancelled`,
  `${refundedOrphanRetry.stderr.trim()} ${resolvedOrphanRetry} ${cancelledRetry}`,
);

writeFileSync(
  "/tmp/held-stage33-postgrest.conf",
  `db-uri = "postgres://authenticator:stage33@127.0.0.1:5432/held_stage33"
db-schemas = "public"
db-anon-role = "service_role"
server-port = 54331
`,
);
const postgrest = spawn("/tmp/postgrest", ["/tmp/held-stage33-postgrest.conf"], {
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
  "req", "-x509", "-newkey", "rsa:2048", "-keyout", "/tmp/held-stage33-key.pem",
  "-out", "/tmp/held-stage33-cert.pem", "-days", "1", "-nodes",
  "-subj", "/CN=127.0.0.1",
]);

await waitForPort(54331);

const proxy = createServer(
  {
    key: readFileSync("/tmp/held-stage33-key.pem"),
    cert: readFileSync("/tmp/held-stage33-cert.pem"),
  },
  (req, res) => {
    const path = (req.url || "/").replace(/^\/rest\/v1/, "") || "/";
    const headers = { ...req.headers, host: "127.0.0.1:54331" };
    delete headers.authorization;
    delete headers.apikey;
    const upstream = httpRequest(
      { host: "127.0.0.1", port: 54331, path, method: req.method, headers },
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
await new Promise((resolve) => proxy.listen(54332, "127.0.0.1", resolve));

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://127.0.0.1:54332";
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

const missingBooking = randomUUID();
const webhookNormalAsOrphanBooking = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 3100,
        reference: "held_normal_ref",
        metadata: { booking_id: missingBooking },
      },
    }),
  ),
);
check(
  "webhook that presents a normal payment reference as an orphan with a different booking ID returns HTTP 500",
  webhookNormalAsOrphanBooking.status === 500 &&
    paymentState("held_normal_ref") === `${bookingA} paystack 3100 cancelled` &&
    referenceCount("held_normal_ref") === "1 0 1",
  `${webhookNormalAsOrphanBooking.status} ${JSON.stringify(webhookNormalAsOrphanBooking.body)} ${referenceCount("held_normal_ref")}`,
);

const webhookNormalAsOrphanProvider = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_normal_as_orphan_provider",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "held_normal_ref",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 3100,
          metadata: {},
        },
      },
    }),
  ),
);
check(
  "webhook that presents a normal payment reference as an orphan with a different provider returns HTTP 500",
  webhookNormalAsOrphanProvider.status === 500 &&
    paymentState("held_normal_ref") === `${bookingA} paystack 3100 cancelled` &&
    referenceCount("held_normal_ref") === "1 0 1",
  `${webhookNormalAsOrphanProvider.status} ${JSON.stringify(webhookNormalAsOrphanProvider.body)}`,
);

const webhookOrphanAsNormal = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 4200,
        reference: "held_orphan_ref",
        metadata: { booking_id: bookingB },
      },
    }),
  ),
);
check(
  "webhook that presents an orphan reference as a normal payment returns HTTP 500",
  webhookOrphanAsNormal.status === 500 &&
    orphanState("held_orphan_ref") === `paystack 4200 ${bookingA} open` &&
    bookingStatus(bookingB) === "pending" &&
    referenceCount("held_orphan_ref") === "0 1 1",
  `${webhookOrphanAsNormal.status} ${JSON.stringify(webhookOrphanAsNormal.body)} ${bookingStatus(bookingB)}`,
);

const webhookOrphanDifferentBooking = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 1,
        reference: "held_orphan_ref",
        metadata: { booking_id: missingBooking },
      },
    }),
  ),
);
check(
  "webhook that presents an orphan reference for a different booking returns HTTP 500",
  webhookOrphanDifferentBooking.status === 500 &&
    orphanState("held_orphan_ref") === `paystack 4200 ${bookingA} open` &&
    referenceCount("held_orphan_ref") === "0 1 1",
  `${webhookOrphanDifferentBooking.status} ${JSON.stringify(webhookOrphanDifferentBooking.body)}`,
);

const webhookOrphanDifferentProvider = await readJson(
  await stripePost(
    stripeRequest({
      id: "evt_orphan_provider",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "held_orphan_ref",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 4200,
          metadata: { booking_id: bookingA },
        },
      },
    }),
  ),
);
check(
  "webhook that presents an orphan reference from a different provider returns HTTP 500",
  webhookOrphanDifferentProvider.status === 500 &&
    orphanState("held_orphan_ref") === `paystack 4200 ${bookingA} open` &&
    bookingStatus(bookingA) === "pending" &&
    referenceCount("held_orphan_ref") === "0 1 1",
  `${webhookOrphanDifferentProvider.status} ${JSON.stringify(webhookOrphanDifferentProvider.body)} ${bookingStatus(bookingA)}`,
);

const orphanRetryBooking = must(`
  select booking_id from orphan_payments where provider_reference = 'held_orphan_retry'
`);
const webhookOrphanAsExistingBooking = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 4200,
        reference: "held_orphan_ref",
        metadata: { booking_id: bookingA },
      },
    }),
  ),
);
check(
  "webhook does not allocate an existing orphan reference onto its original booking",
  webhookOrphanAsExistingBooking.status === 500 &&
    orphanState("held_orphan_ref") === `paystack 4200 ${bookingA} open` &&
    bookingStatus(bookingA) === "pending" &&
    referenceCount("held_orphan_ref") === "0 1 1",
  `${webhookOrphanAsExistingBooking.status} ${JSON.stringify(webhookOrphanAsExistingBooking.body)} ${bookingStatus(bookingA)}`,
);

const webhookOrphanRetry = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 4500,
        reference: "held_orphan_retry",
        metadata: { booking_id: orphanRetryBooking },
      },
    }),
  ),
);
const webhookPaymentRetry = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 3000,
        reference: "held_keep_allocated",
        metadata: { booking_id: bookingC },
      },
    }),
  ),
);
check(
  "matching webhook retries stay idempotent and keep the original record",
    webhookOrphanRetry.status === 200 &&
    webhookPaymentRetry.status === 200 &&
    orphanState("held_orphan_retry") === `paystack 4500 ${orphanRetryBooking} open` &&
    paymentState("held_keep_allocated") === `${bookingC} paystack 3000 allocated` &&
    bookingStatus(bookingC) === "confirmed",
  `${webhookOrphanRetry.status} ${JSON.stringify(webhookOrphanRetry.body)} ${webhookPaymentRetry.status} ${JSON.stringify(webhookPaymentRetry.body)} ${paymentState("held_keep_allocated")}`,
);

proxy.close();
postgrest.kill("SIGTERM");
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage33"]);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "alter role authenticator login password 'stage32'"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.3 security checks passed");
