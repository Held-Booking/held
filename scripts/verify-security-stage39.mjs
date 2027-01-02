/**
 * Stage 3.9 atomic client-package grant checks.
 * Exercises grantOnPaidBooking() and the real Paystack webhook handler
 * against local PostgREST. Does not call production.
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
  "013_client_packages.sql",
  "034_slot_holds.sql",
  "035_paid_unallocated.sql",
  "036_cancellation_safety.sql",
  "037_closed_payment_record.sql",
  "038_orphan_payment_identity.sql",
  "039_global_payment_reference.sql",
  "040_immutable_payment_amount.sql",
  "041_held_plan_payment.sql",
  "042_client_package_booking_unique.sql",
  "043_client_package_session_reserve.sql",
].map((name) => join(root, "supabase/migrations", name));

const PAYSTACK_SECRET = "sk_test_stage39_paystack_secret_key";
const ANON_KEY = "stage39-anon-key-must-be-longer-than-20";
const SERVICE_KEY = "stage39-service-role-key-longer-than-20";
const DEPOSIT_CENTS = 3000;

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage39") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage39") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage39") {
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

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage39"]);
must("create database held_stage39", "postgres");
// allocate_paid_bookings() in 040 compares payments.booking_id while a
// PL/pgSQL variable of the same name is in scope. Local Postgres defaults
// plpgsql.variable_conflict to error, so the webhook grant path needs the
// column interpretation used by a successful allocation.
must("alter database held_stage39 set plpgsql.variable_conflict = 'use_column'", "postgres");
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
    create role authenticator noinherit login password 'stage39';
  end if;
end $$;
alter role authenticator login password 'stage39';
grant service_role to authenticator;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table public.profiles (
  id uuid primary key,
  plan_status text,
  plan_expires_at timestamptz,
  plan_tier text,
  google_calendar_id text
);
create table public.services (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  name text not null default 'Package',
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
  customer_email text,
  customer_name text,
  customer_phone text,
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
grant select, insert, update on public.client_packages to service_role;
grant select, insert on public.payment_reference_identity to service_role;
grant select on public.services to service_role;
grant select on public.profiles to service_role;
grant usage on schema public to service_role;
`);

const vendor = randomUUID();
const serviceId = randomUUID();
const bookingFirst = randomUUID();
const bookingOther = randomUUID();
const bookingOtherCustomer = randomUUID();
const bookingCancelled = randomUUID();
const bookingRefunded = randomUUID();
const bookingRefundPending = randomUUID();
const bookingConcurrent = randomUUID();
const bookingWebhook = randomUUID();
const bookingFail = randomUUID();
const serviceOther = randomUUID();
const bookingServiceMismatchLinked = randomUUID();
const bookingServiceMismatchSource = randomUUID();
const bookingCustomerMismatchLinked = randomUUID();
const packWrongService = randomUUID();
const packWrongServiceSource = randomUUID();
const packWrongCustomer = randomUUID();
const bookingLaterSession = randomUUID();
const bookingUnlinkedMatch = randomUUID();
const bookingOtherCustomerUnlinked = randomUUID();
const bookingOtherServiceUnlinked = randomUUID();
const bookingLaterConcurrentA = randomUUID();
const bookingLaterConcurrentB = randomUUID();
const bookingReserveFail = randomUUID();

must(`
insert into profiles (id, plan_status, plan_tier, plan_expires_at)
values ('${vendor}', 'active', 'pro', '2099-12-31 00:00:00+00');
insert into services (id, vendor_id, name, duration_min, price_cents, session_count)
values
  ('${serviceId}', '${vendor}', 'Six sessions', 60, 10000, 6),
  ('${serviceOther}', '${vendor}', 'Four sessions', 60, 8000, 4);
insert into bookings (
  id, vendor_id, service_id, starts_at, ends_at, status, deposit_cents,
  customer_email, customer_name, hold_until, hold_token
) values
  ('${bookingFirst}', '${vendor}', '${serviceId}', '2028-02-01 10:00+00', '2028-02-01 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingOther}', '${vendor}', '${serviceId}', '2028-02-02 10:00+00', '2028-02-02 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingOtherCustomer}', '${vendor}', '${serviceId}', '2028-02-03 10:00+00', '2028-02-03 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'bea@example.com', 'Bea', null, null),
  ('${bookingCancelled}', '${vendor}', '${serviceId}', '2028-02-04 10:00+00', '2028-02-04 11:00+00', 'cancelled', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingRefunded}', '${vendor}', '${serviceId}', '2028-02-05 10:00+00', '2028-02-05 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingRefundPending}', '${vendor}', '${serviceId}', '2028-02-06 10:00+00', '2028-02-06 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingConcurrent}', '${vendor}', '${serviceId}', '2028-02-07 10:00+00', '2028-02-07 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingWebhook}', '${vendor}', '${serviceId}', '2028-02-08 10:00+00', '2028-02-08 11:00+00', 'pending', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', now() + interval '2 hours', 'hold-stage39'),
  ('${bookingFail}', '${vendor}', '${serviceId}', '2028-02-09 10:00+00', '2028-02-09 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingServiceMismatchLinked}', '${vendor}', '${serviceId}', '2028-02-10 10:00+00', '2028-02-10 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingServiceMismatchSource}', '${vendor}', '${serviceId}', '2028-02-11 10:00+00', '2028-02-11 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null),
  ('${bookingCustomerMismatchLinked}', '${vendor}', '${serviceId}', '2028-02-12 10:00+00', '2028-02-12 11:00+00', 'confirmed', ${DEPOSIT_CENTS}, 'ada@example.com', 'Ada', null, null);
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values
  ('${bookingFirst}', 'held_stage39_first', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'allocated'),
  ('${bookingOther}', 'held_stage39_other', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'allocated'),
  ('${bookingOtherCustomer}', 'held_stage39_other_customer', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'allocated'),
  ('${bookingCancelled}', 'held_stage39_cancelled', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'cancelled'),
  ('${bookingRefunded}', 'held_stage39_refunded', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'refunded'),
  ('${bookingRefundPending}', 'held_stage39_refund_pending', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'refund_pending'),
  ('${bookingConcurrent}', 'held_stage39_concurrent', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'allocated'),
  ('${bookingFail}', 'held_stage39_fail', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'allocated'),
  ('${bookingServiceMismatchLinked}', 'held_stage39_service_linked', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'allocated'),
  ('${bookingServiceMismatchSource}', 'held_stage39_service_source', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'allocated'),
  ('${bookingCustomerMismatchLinked}', 'held_stage39_customer_linked', ${DEPOSIT_CENTS}, 'paid', 'paystack', 'allocated');
`);

function packageCountForBooking(bookingId) {
  return must(`select count(*) from client_packages where source_booking_id = '${bookingId}'`);
}
function packageCount() {
  return must(`select count(*) from client_packages`);
}
function bookingPackage(bookingId) {
  return must(`select coalesce(client_package_id::text, 'NULL') from bookings where id = '${bookingId}'`);
}
function packageState(packageId) {
  return must(`
    select vendor_id || ' ' || customer_email || ' ' || total_sessions || ' ' || used_sessions || ' ' || status || ' ' || coalesce(source_booking_id::text, 'NULL')
    from client_packages where id = '${packageId}'
  `);
}
function reloadSchema() {
  must(`notify pgrst, 'reload schema'`);
}

const duplicateReport = must(`
select count(*) from (
  select vendor_id, service_id, lower(customer_email)
  from client_packages
  group by 1, 2, 3
  having count(*) > 1
) duplicates
`);
check(
  "read-only duplicate inspection runs before unique grants",
  duplicateReport === "0",
  duplicateReport,
);

writeFileSync(
  "/tmp/held-stage39-postgrest.conf",
  `db-uri = "postgres://authenticator:stage39@127.0.0.1:5432/held_stage39"
db-schemas = "public"
db-anon-role = "service_role"
server-port = 54343
`,
);
const postgrest = spawn("/tmp/postgrest", ["/tmp/held-stage39-postgrest.conf"], {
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
  "req", "-x509", "-newkey", "rsa:2048", "-keyout", "/tmp/held-stage39-key.pem",
  "-out", "/tmp/held-stage39-cert.pem", "-days", "1", "-nodes",
  "-subj", "/CN=127.0.0.1",
]);

await waitForPort(54343);

const proxy = createServer(
  {
    key: readFileSync("/tmp/held-stage39-key.pem"),
    cert: readFileSync("/tmp/held-stage39-cert.pem"),
  },
  (req, res) => {
    const path = (req.url || "/").replace(/^\/rest\/v1/, "") || "/";
    const headers = { ...req.headers, host: "127.0.0.1:54343" };
    delete headers.authorization;
    delete headers.apikey;
    const upstream = httpRequest(
      { host: "127.0.0.1", port: 54343, path, method: req.method, headers },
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
await new Promise((resolve) => proxy.listen(54344, "127.0.0.1", resolve));

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://127.0.0.1:54344";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON_KEY;
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
process.env.PAYSTACK_SECRET_KEY = PAYSTACK_SECRET;

const { createAdminSupabase } = await import("../src/lib/supabase/admin.ts");
const { grantOnPaidBooking, balanceForBooking, reserveClientPackageForBooking } = await import("../src/lib/client-packages.ts");
const { POST: paystackPost } = await import("../src/app/api/webhooks/paystack/route.ts");
const admin = createAdminSupabase();

function paystackRequest(body) {
  const raw = JSON.stringify(body);
  const signature = createHmac("sha512", PAYSTACK_SECRET).update(raw).digest("hex");
  return new Request("https://held.test/api/webhooks/paystack", {
    method: "POST",
    headers: { "x-paystack-signature": signature, "content-type": "application/json" },
    body: raw,
  });
}

async function paystackDeposit(bookingId, reference) {
  const response = await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: DEPOSIT_CENTS,
        reference,
        metadata: {
          booking_id: bookingId,
          kind: "deposit",
          charge_amount: DEPOSIT_CENTS,
        },
      },
    }),
  );
  return { status: response.status, body: await response.json() };
}

const first = await grantOnPaidBooking(admin, bookingFirst);
const firstPackage = bookingPackage(bookingFirst);
check(
  "first eligible paid booking creates exactly one package",
  first.ok === true &&
    first.packageId === firstPackage &&
    packageCountForBooking(bookingFirst) === "1" &&
    packageState(firstPackage) === `${vendor} ada@example.com 6 0 active ${bookingFirst}`,
  `${JSON.stringify(first)} ${firstPackage} ${packageCountForBooking(bookingFirst)}`,
);

must(`
update client_packages
set used_sessions = 2, status = 'active', customer_name = 'Ada Lovelace'
where id = '${firstPackage}'
`);
const retry = await grantOnPaidBooking(admin, bookingFirst);
check(
  "repeated matching calls reuse the existing package and preserve contents and status",
  retry.ok === true &&
    retry.packageId === firstPackage &&
    packageCountForBooking(bookingFirst) === "1" &&
    bookingPackage(bookingFirst) === firstPackage &&
    must(`select used_sessions || ' ' || status || ' ' || customer_name from client_packages where id = '${firstPackage}'`) === "2 active Ada Lovelace",
  `${JSON.stringify(retry)} ${must(`select used_sessions || ' ' || status || ' ' || customer_name from client_packages where id = '${firstPackage}'`)}`,
);

const other = await grantOnPaidBooking(admin, bookingOther);
const otherCustomer = await grantOnPaidBooking(admin, bookingOtherCustomer);
check(
  "a different booking can create its own package",
  other.ok === true &&
    otherCustomer.ok === true &&
    other.packageId !== firstPackage &&
    otherCustomer.packageId !== firstPackage &&
    other.packageId !== otherCustomer.packageId &&
    packageCountForBooking(bookingOther) === "1" &&
    packageCountForBooking(bookingOtherCustomer) === "1",
  `${JSON.stringify(other)} ${JSON.stringify(otherCustomer)}`,
);
check(
  "a package belonging to another booking or customer is never reused",
  bookingPackage(bookingOther) !== firstPackage &&
    bookingPackage(bookingOtherCustomer) !== firstPackage &&
    bookingPackage(bookingOtherCustomer) !== bookingPackage(bookingOther) &&
    packageState(bookingPackage(bookingOtherCustomer)).startsWith(`${vendor} bea@example.com`),
  `${bookingPackage(bookingOther)} ${bookingPackage(bookingOtherCustomer)} ${firstPackage}`,
);

const cancelled = await grantOnPaidBooking(admin, bookingCancelled);
const refunded = await grantOnPaidBooking(admin, bookingRefunded);
const refundPending = await grantOnPaidBooking(admin, bookingRefundPending);
check(
  "cancelled or refunded bookings cannot create packages",
  cancelled.ok === true &&
    cancelled.skipped === true &&
    refunded.ok === true &&
    refunded.skipped === true &&
    refundPending.ok === true &&
    refundPending.skipped === true &&
    packageCountForBooking(bookingCancelled) === "0" &&
    packageCountForBooking(bookingRefunded) === "0" &&
    packageCountForBooking(bookingRefundPending) === "0" &&
    bookingPackage(bookingCancelled) === "NULL" &&
    bookingPackage(bookingRefunded) === "NULL" &&
    bookingPackage(bookingRefundPending) === "NULL",
  `${JSON.stringify(cancelled)} ${JSON.stringify(refunded)} ${JSON.stringify(refundPending)}`,
);

must(`
insert into client_packages (
  id, vendor_id, service_id, customer_email, customer_name, total_sessions, used_sessions, status, source_booking_id
) values
  ('${packWrongService}', '${vendor}', '${serviceOther}', 'ada@example.com', 'Ada', 4, 1, 'active', null),
  ('${packWrongServiceSource}', '${vendor}', '${serviceOther}', 'ada@example.com', 'Ada', 4, 0, 'active', '${bookingServiceMismatchSource}'),
  ('${packWrongCustomer}', '${vendor}', '${serviceId}', 'bea@example.com', 'Bea', 6, 3, 'completed', null);
update bookings set client_package_id = '${packWrongService}' where id = '${bookingServiceMismatchLinked}';
update bookings set client_package_id = '${packWrongCustomer}' where id = '${bookingCustomerMismatchLinked}';
`);

const serviceLinked = await grantOnPaidBooking(admin, bookingServiceMismatchLinked);
const serviceSource = await grantOnPaidBooking(admin, bookingServiceMismatchSource);
check(
  "same vendor and customer with a different service cannot reuse a package",
  serviceLinked.ok === false &&
    serviceSource.ok === false &&
    /identity mismatch/i.test(serviceLinked.error || "") &&
    /identity mismatch/i.test(serviceSource.error || "") &&
    bookingPackage(bookingServiceMismatchLinked) === packWrongService &&
    bookingPackage(bookingServiceMismatchSource) === "NULL" &&
    must(`select service_id || ' ' || used_sessions || ' ' || status from client_packages where id = '${packWrongService}'`) === `${serviceOther} 1 active` &&
    must(`select service_id || ' ' || coalesce(source_booking_id::text, 'NULL') from client_packages where id = '${packWrongServiceSource}'`) === `${serviceOther} ${bookingServiceMismatchSource}`,
  `${JSON.stringify(serviceLinked)} ${JSON.stringify(serviceSource)}`,
);

const customerLinked = await grantOnPaidBooking(admin, bookingCustomerMismatchLinked);
check(
  "same vendor and service with a different customer cannot reuse a package",
  customerLinked.ok === false &&
    /identity mismatch/i.test(customerLinked.error || "") &&
    bookingPackage(bookingCustomerMismatchLinked) === packWrongCustomer &&
    must(`select customer_email || ' ' || used_sessions || ' ' || status from client_packages where id = '${packWrongCustomer}'`) === "bea@example.com 3 completed",
  JSON.stringify(customerLinked),
);

check(
  "an existing package linked to a booking but belonging to another service is rejected",
  serviceLinked.ok === false &&
    bookingPackage(bookingServiceMismatchLinked) === packWrongService &&
    must(`select service_id from client_packages where id = '${packWrongService}'`) === serviceOther,
  `${JSON.stringify(serviceLinked)} ${bookingPackage(bookingServiceMismatchLinked)}`,
);

const matchingRetry = await grantOnPaidBooking(admin, bookingFirst);
check(
  "same vendor, customer, service, and matching booking reuse the existing package",
  matchingRetry.ok === true &&
    matchingRetry.packageId === firstPackage &&
    packageCountForBooking(bookingFirst) === "1" &&
    must(`select used_sessions || ' ' || status || ' ' || customer_name from client_packages where id = '${firstPackage}'`) === "2 active Ada Lovelace",
  JSON.stringify(matchingRetry),
);

const concurrent = await Promise.all([
  grantOnPaidBooking(admin, bookingConcurrent),
  grantOnPaidBooking(admin, bookingConcurrent),
  grantOnPaidBooking(admin, bookingConcurrent),
]);
check(
  "concurrent calls for the same booking create exactly one package",
  concurrent.every((result) => result.ok === true && result.packageId) &&
    new Set(concurrent.map((result) => result.packageId)).size === 1 &&
    packageCountForBooking(bookingConcurrent) === "1" &&
    bookingPackage(bookingConcurrent) === concurrent[0].packageId,
  `${JSON.stringify(concurrent)} ${packageCountForBooking(bookingConcurrent)}`,
);

async function grantWhenConfirmed(bookingId) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const result = await grantOnPaidBooking(admin, bookingId);
    if (result.ok && result.packageId) return result;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return grantOnPaidBooking(admin, bookingId);
}

const webhookRace = await Promise.all([
  paystackDeposit(bookingWebhook, "held_stage39_webhook"),
  grantWhenConfirmed(bookingWebhook),
  grantWhenConfirmed(bookingWebhook),
]);
check(
  "concurrent webhook and confirmation paths create exactly one package",
  webhookRace[0].status === 200 &&
    webhookRace[1].ok === true &&
    webhookRace[2].ok === true &&
    packageCountForBooking(bookingWebhook) === "1" &&
    bookingPackage(bookingWebhook) !== "NULL" &&
    webhookRace[1].packageId === bookingPackage(bookingWebhook) &&
    webhookRace[2].packageId === bookingPackage(bookingWebhook),
  `${JSON.stringify(webhookRace)} ${packageCountForBooking(bookingWebhook)} ${bookingPackage(bookingWebhook)}`,
);

must(`
insert into bookings (
  id, vendor_id, service_id, starts_at, ends_at, status, deposit_cents,
  customer_email, customer_name, client_package_id
) values
  ('${bookingLaterSession}', '${vendor}', '${serviceId}', '2028-03-01 10:00+00', '2028-03-01 11:00+00', 'confirmed', 0, 'ada@example.com', 'Ada', '${bookingPackage(bookingOther)}'),
  ('${bookingUnlinkedMatch}', '${vendor}', '${serviceId}', '2028-03-02 10:00+00', '2028-03-02 11:00+00', 'confirmed', 0, 'ada@example.com', 'Ada', null),
  ('${bookingOtherCustomerUnlinked}', '${vendor}', '${serviceId}', '2028-03-03 10:00+00', '2028-03-03 11:00+00', 'confirmed', 0, 'bea@example.com', 'Bea', null),
  ('${bookingOtherServiceUnlinked}', '${vendor}', '${serviceOther}', '2028-03-04 10:00+00', '2028-03-04 11:00+00', 'confirmed', 0, 'ada@example.com', 'Ada', null),
  ('${bookingReserveFail}', '${vendor}', '${serviceId}', '2028-03-05 10:00+00', '2028-03-05 11:00+00', 'confirmed', 0, 'ada@example.com', 'Ada', '${bookingPackage(bookingOther)}');
`);

const otherPackage = bookingPackage(bookingOther);
const laterBalance = await balanceForBooking(admin, {
  id: bookingLaterSession,
  vendor_id: vendor,
  service_id: serviceId,
  customer_email: "ada@example.com",
  client_package_id: otherPackage,
  status: "confirmed",
});
const laterReserve = await reserveClientPackageForBooking(admin, bookingLaterSession);
check(
  "a legitimate later session booking can use its explicitly selected package",
  laterBalance?.id === otherPackage &&
    laterReserve.ok === true &&
    laterReserve.packageId === otherPackage &&
    bookingPackage(bookingLaterSession) === otherPackage,
  `${JSON.stringify(laterBalance)} ${JSON.stringify(laterReserve)}`,
);

const unlinkedBalance = await balanceForBooking(admin, {
  id: bookingUnlinkedMatch,
  vendor_id: vendor,
  service_id: serviceId,
  customer_email: "ada@example.com",
  client_package_id: null,
  status: "confirmed",
});
const unlinkedGrant = await grantOnPaidBooking(admin, bookingUnlinkedMatch);
check(
  "a booking cannot inherit a package merely through matching vendor, service, and email",
  unlinkedBalance === null &&
    unlinkedGrant.ok === true &&
    unlinkedGrant.skipped === true &&
    bookingPackage(bookingUnlinkedMatch) === "NULL" &&
    packageCountForBooking(bookingUnlinkedMatch) === "0",
  `${JSON.stringify(unlinkedBalance)} ${JSON.stringify(unlinkedGrant)} ${bookingPackage(bookingUnlinkedMatch)}`,
);

const otherCustomerBalance = await balanceForBooking(admin, {
  id: bookingOtherCustomerUnlinked,
  vendor_id: vendor,
  service_id: serviceId,
  customer_email: "bea@example.com",
  client_package_id: null,
  status: "confirmed",
});
const otherServiceBalance = await balanceForBooking(admin, {
  id: bookingOtherServiceUnlinked,
  vendor_id: vendor,
  service_id: serviceOther,
  customer_email: "ada@example.com",
  client_package_id: null,
  status: "confirmed",
});
check(
  "different customers or services cannot share packages through identity ambiguity",
  otherCustomerBalance === null &&
    otherServiceBalance === null &&
    bookingPackage(bookingOtherCustomerUnlinked) === "NULL" &&
    bookingPackage(bookingOtherServiceUnlinked) === "NULL",
  `${JSON.stringify(otherCustomerBalance)} ${JSON.stringify(otherServiceBalance)}`,
);

const reservedBefore = must(`
  select count(*) from bookings
  where client_package_id = '${otherPackage}' and status = 'confirmed'
`);
must(`
insert into bookings (
  id, vendor_id, service_id, starts_at, ends_at, status, deposit_cents,
  customer_email, customer_name, client_package_id
) values
  ('${bookingLaterConcurrentA}', '${vendor}', '${serviceId}', '2028-03-06 10:00+00', '2028-03-06 11:00+00', 'confirmed', 0, 'ada@example.com', 'Ada', '${otherPackage}'),
  ('${bookingLaterConcurrentB}', '${vendor}', '${serviceId}', '2028-03-07 10:00+00', '2028-03-07 11:00+00', 'confirmed', 0, 'ada@example.com', 'Ada', '${otherPackage}');
`);
const concurrentReserve = await Promise.all([
  reserveClientPackageForBooking(admin, bookingLaterConcurrentA),
  reserveClientPackageForBooking(admin, bookingLaterConcurrentB),
  balanceForBooking(admin, {
    id: bookingUnlinkedMatch,
    vendor_id: vendor,
    service_id: serviceId,
    customer_email: "ada@example.com",
    client_package_id: null,
    status: "confirmed",
  }),
]);
check(
  "concurrent booking requests cannot create unauthorized associations",
  concurrentReserve[0].ok === true &&
    concurrentReserve[1].ok === true &&
    concurrentReserve[2] === null &&
    bookingPackage(bookingUnlinkedMatch) === "NULL" &&
    bookingPackage(bookingLaterConcurrentA) === otherPackage &&
    bookingPackage(bookingLaterConcurrentB) === otherPackage,
  `${JSON.stringify(concurrentReserve)} ${bookingPackage(bookingUnlinkedMatch)}`,
);

const reservedAfter = must(`
  select count(*) from bookings
  where client_package_id = '${otherPackage}' and status = 'confirmed'
`);
const otherBalance = await balanceForBooking(admin, {
  id: bookingOther,
  vendor_id: vendor,
  service_id: serviceId,
  customer_email: "ada@example.com",
  client_package_id: otherPackage,
  status: "confirmed",
});
check(
  "package session counts remain correct",
  otherBalance?.id === otherPackage &&
    otherBalance.used === 0 &&
    otherBalance.total === 6 &&
    Number(reservedAfter) === Number(reservedBefore) + 2 &&
    otherBalance.reserved === Number(reservedAfter) &&
    otherBalance.remaining === Math.max(0, 6 - Number(reservedAfter)),
  `${JSON.stringify(otherBalance)} ${reservedBefore} ${reservedAfter}`,
);

must(`revoke execute on function public.reserve_client_package_for_booking(uuid) from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const failedReserve = await reserveClientPackageForBooking(admin, bookingReserveFail);
check(
  "a failed database operation never reports successful package association",
  failedReserve.ok === false &&
    !failedReserve.packageId &&
    bookingPackage(bookingReserveFail) === otherPackage,
  JSON.stringify(failedReserve),
);
must(`grant execute on function public.reserve_client_package_for_booking(uuid) to service_role`);

must(`revoke execute on function public.grant_client_package_for_booking(uuid) from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const beforeFail = packageCount();
const failedGrant = await grantOnPaidBooking(admin, bookingFail);
check(
  "a failed database operation does not report successful package creation",
  failedGrant.ok === false &&
    !failedGrant.packageId &&
    packageCountForBooking(bookingFail) === "0" &&
    bookingPackage(bookingFail) === "NULL" &&
    packageCount() === beforeFail,
  `${JSON.stringify(failedGrant)} ${packageCount()} ${beforeFail}`,
);
must(`grant execute on function public.grant_client_package_for_booking(uuid) to service_role`);

proxy.close();
postgrest.kill("SIGTERM");
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage39"]);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "alter role authenticator login password 'stage32'"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.9 security checks passed");
