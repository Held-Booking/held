/**
 * Stage 3.6 balance-payment identity and amount verification checks.
 * Invokes the real Paystack webhook handler, and the Stripe handler for the
 * fail-closed verification path. Stripe checkout has no balance webhook.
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
const migration040 = migrations[migrations.length - 1];

const PAYSTACK_SECRET = "sk_test_stage36_paystack_secret_key";
const STRIPE_SECRET = "sk_test_stage36_stripe_secret_key";
const STRIPE_WEBHOOK_SECRET = "whsec_stage36_test_secret";
const ANON_KEY = "stage36-anon-key-must-be-longer-than-20";
const SERVICE_KEY = "stage36-service-role-key-longer-than-20";
const BALANCE_CENTS = 7000;

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage36") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage36") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage36") {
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
  "note  Stripe checkout has no balance webhook path. Stripe sessions call fulfillPayment only. Balance coverage uses the Paystack webhook and shared fulfillBalance().",
);

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage36"]);
must("create database held_stage36", "postgres");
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
    create role authenticator noinherit login password 'stage36';
  end if;
end $$;
alter role authenticator login password 'stage36';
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
const bookingFirst = randomUUID();
const bookingReuse = randomUUID();
const bookingOther = randomUUID();
const bookingProvider = randomUUID();
const bookingNullPaid = randomUUID();
const bookingRecordFail = randomUUID();
const bookingTerminal = randomUUID();
const bookingStripe = randomUUID();
const bookingClosed = randomUUID();

must(`
insert into profiles (id, plan_status, plan_tier) values ('${vendor}', 'active', 'free');
insert into services (id, vendor_id, name, duration_min, price_cents)
values ('${serviceId}', '${vendor}', 'Cut', 60, 10000);
insert into bookings (id, vendor_id, service_id, starts_at, ends_at, status, deposit_cents, balance_paid_at)
values
  ('${bookingFirst}', '${vendor}', '${serviceId}', '2027-12-01 10:00+00', '2027-12-01 11:00+00', 'confirmed', 3000, null),
  ('${bookingReuse}', '${vendor}', '${serviceId}', '2027-12-02 10:00+00', '2027-12-02 11:00+00', 'confirmed', 3000, null),
  ('${bookingOther}', '${vendor}', '${serviceId}', '2027-12-03 10:00+00', '2027-12-03 11:00+00', 'confirmed', 3000, null),
  ('${bookingProvider}', '${vendor}', '${serviceId}', '2027-12-04 10:00+00', '2027-12-04 11:00+00', 'confirmed', 3000, null),
  ('${bookingNullPaid}', '${vendor}', '${serviceId}', '2027-12-05 10:00+00', '2027-12-05 11:00+00', 'confirmed', 3000, null),
  ('${bookingRecordFail}', '${vendor}', '${serviceId}', '2027-12-06 10:00+00', '2027-12-06 11:00+00', 'confirmed', 3000, null),
  ('${bookingTerminal}', '${vendor}', '${serviceId}', '2027-12-07 10:00+00', '2027-12-07 11:00+00', 'confirmed', 3000, now()),
  ('${bookingStripe}', '${vendor}', '${serviceId}', '2027-12-08 10:00+00', '2027-12-08 11:00+00', 'confirmed', 3000, null),
  ('${bookingClosed}', '${vendor}', '${serviceId}', '2027-12-09 10:00+00', '2027-12-09 11:00+00', 'cancelled', 3000, null);
update bookings set cancellation_reason = 'customer' where id = '${bookingClosed}';
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values
  ('${bookingNullPaid}', 'heldbal_existing_null_paid', ${BALANCE_CENTS}, 'paid', 'paystack', null),
  ('${bookingProvider}', 'heldbal_stripe_owned', ${BALANCE_CENTS}, 'paid', 'stripe', null),
  ('${bookingTerminal}', 'heldbal_terminal_refund', ${BALANCE_CENTS}, 'paid', 'paystack', 'refund_pending'),
  ('${bookingStripe}', 'held_stage36_stripe_deposit', 3000, 'paid', 'stripe', 'allocated');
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
  "/tmp/held-stage36-postgrest.conf",
  `db-uri = "postgres://authenticator:stage36@127.0.0.1:5432/held_stage36"
db-schemas = "public"
db-anon-role = "service_role"
server-port = 54337
`,
);
const postgrest = spawn("/tmp/postgrest", ["/tmp/held-stage36-postgrest.conf"], {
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
  "req", "-x509", "-newkey", "rsa:2048", "-keyout", "/tmp/held-stage36-key.pem",
  "-out", "/tmp/held-stage36-cert.pem", "-days", "1", "-nodes",
  "-subj", "/CN=127.0.0.1",
]);

await waitForPort(54337);

const proxy = createServer(
  {
    key: readFileSync("/tmp/held-stage36-key.pem"),
    cert: readFileSync("/tmp/held-stage36-cert.pem"),
  },
  (req, res) => {
    const path = (req.url || "/").replace(/^\/rest\/v1/, "") || "/";
    const headers = { ...req.headers, host: "127.0.0.1:54337" };
    delete headers.authorization;
    delete headers.apikey;
    const upstream = httpRequest(
      { host: "127.0.0.1", port: 54337, path, method: req.method, headers },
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
await new Promise((resolve) => proxy.listen(54338, "127.0.0.1", resolve));

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://127.0.0.1:54338";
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
        id: `evt_stage36_${amount}_${Date.now()}`,
        object: "event",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "held_stage36_stripe_deposit",
            object: "checkout.session",
            payment_status: "paid",
            amount_total: amount,
            metadata: { booking_id: bookingStripe, kind: "balance" },
          },
        },
      }),
    ),
  );
}

const firstPay = await paystackBalance({
  bookingId: bookingFirst,
  reference: "heldbal_first_time",
});
check(
  "first-time balance payment succeeds with migration 040 installed",
  firstPay.status === 200 &&
    firstPay.body?.ok === true &&
    paymentState("heldbal_first_time") === `${bookingFirst} paystack ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_first_time") === `paystack ${bookingFirst} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingFirst) !== "NULL" &&
    bookingStatus(bookingFirst) === "confirmed",
  `${firstPay.status} ${JSON.stringify(firstPay.body)} ${paymentCount("heldbal_first_time")} ${balancePaidAt(bookingFirst)}`,
);

const firstPaidAt = balancePaidAt(bookingFirst);
const matchRetry = await paystackBalance({
  bookingId: bookingFirst,
  reference: "heldbal_first_time",
});
check(
  "matching balance-payment retry returns HTTP 200 and keeps the original record",
  matchRetry.status === 200 &&
    matchRetry.body?.ok === true &&
    paymentState("heldbal_first_time") === `${bookingFirst} paystack ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_first_time") === `paystack ${bookingFirst} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingFirst) === firstPaidAt,
  `${matchRetry.status} ${JSON.stringify(matchRetry.body)}`,
);

const amountMismatch = await paystackBalance({
  bookingId: bookingFirst,
  reference: "heldbal_first_time",
  amount: 1,
});
check(
  "same balance reference with a different amount is rejected",
  amountMismatch.status === 500 &&
    !acknowledged(amountMismatch) &&
    paymentState("heldbal_first_time") === `${bookingFirst} paystack ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_first_time") === `paystack ${bookingFirst} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingFirst) === firstPaidAt,
  `${amountMismatch.status} ${JSON.stringify(amountMismatch.body)}`,
);

const reusePay = await paystackBalance({
  bookingId: bookingReuse,
  reference: "heldbal_reuse_booking",
});
const reusePaidAt = balancePaidAt(bookingReuse);
const bookingMismatch = await paystackBalance({
  bookingId: bookingOther,
  reference: "heldbal_reuse_booking",
});
check(
  "same balance reference with a different booking ID is rejected",
  reusePay.status === 200 &&
    bookingMismatch.status === 500 &&
    !acknowledged(bookingMismatch) &&
    paymentState("heldbal_reuse_booking") === `${bookingReuse} paystack ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_reuse_booking") === `paystack ${bookingReuse} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingReuse) === reusePaidAt &&
    balancePaidAt(bookingOther) === "NULL" &&
    bookingStatus(bookingOther) === "confirmed",
  `${bookingMismatch.status} ${JSON.stringify(bookingMismatch.body)} ${balancePaidAt(bookingOther)}`,
);

const providerMismatch = await paystackBalance({
  bookingId: bookingProvider,
  reference: "heldbal_stripe_owned",
});
check(
  "same balance reference with a different provider is rejected",
  providerMismatch.status === 500 &&
    !acknowledged(providerMismatch) &&
    paymentState("heldbal_stripe_owned") === `${bookingProvider} stripe ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_stripe_owned") === `stripe ${bookingProvider} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingProvider) === "NULL",
  `${providerMismatch.status} ${JSON.stringify(providerMismatch.body)} ${balancePaidAt(bookingProvider)}`,
);

const existingNullPaid = await paystackBalance({
  bookingId: bookingNullPaid,
  reference: "heldbal_existing_null_paid",
});
check(
  "existing payment reference is accepted when balance_paid_at is still NULL",
  existingNullPaid.status === 200 &&
    existingNullPaid.body?.ok === true &&
    paymentState("heldbal_existing_null_paid") === `${bookingNullPaid} paystack ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_existing_null_paid") === `paystack ${bookingNullPaid} ${BALANCE_CENTS} payment` &&
    balancePaidAt(bookingNullPaid) !== "NULL",
  `${existingNullPaid.status} ${JSON.stringify(existingNullPaid.body)} ${balancePaidAt(bookingNullPaid)}`,
);

must(`update bookings set balance_paid_at = null where id = '${bookingNullPaid}'`);
const existingNullMismatch = await paystackBalance({
  bookingId: bookingNullPaid,
  reference: "heldbal_existing_null_paid",
  amount: 50,
});
check(
  "existing unpaid-balance reference with a different amount does not set balance_paid_at",
  existingNullMismatch.status === 500 &&
    !acknowledged(existingNullMismatch) &&
    paymentState("heldbal_existing_null_paid") === `${bookingNullPaid} paystack ${BALANCE_CENTS} NULL paid` &&
    balancePaidAt(bookingNullPaid) === "NULL",
  `${existingNullMismatch.status} ${JSON.stringify(existingNullMismatch.body)} ${balancePaidAt(bookingNullPaid)}`,
);
must(`update bookings set balance_paid_at = now() where id = '${bookingNullPaid}'`);

const terminalRetry = await paystackBalance({
  bookingId: bookingTerminal,
  reference: "heldbal_terminal_refund",
});
check(
  "terminal balance payment status stays unchanged on retry",
  terminalRetry.status === 200 &&
    terminalRetry.body?.unchanged === true &&
    paymentState("heldbal_terminal_refund") === `${bookingTerminal} paystack ${BALANCE_CENTS} refund_pending paid` &&
    identityState("heldbal_terminal_refund") === `paystack ${bookingTerminal} ${BALANCE_CENTS} payment`,
  `${terminalRetry.status} ${JSON.stringify(terminalRetry.body)} ${paymentState("heldbal_terminal_refund")}`,
);

const closedPay = await paystackBalance({
  bookingId: bookingClosed,
  reference: "heldbal_closed_booking",
});
check(
  "cancelled booking balance payment is recorded without marking the rest paid",
  closedPay.status === 200 &&
    paymentState("heldbal_closed_booking") === `${bookingClosed} paystack ${BALANCE_CENTS} cancelled paid` &&
    balancePaidAt(bookingClosed) === "NULL" &&
    bookingStatus(bookingClosed) === "cancelled",
  `${closedPay.status} ${JSON.stringify(closedPay.body)} ${paymentCount("heldbal_closed_booking")}`,
);

must(`revoke insert, update on public.payments from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const recordFail = await paystackBalance({
  bookingId: bookingRecordFail,
  reference: "heldbal_record_fail",
});
check(
  "failed payment recording does not update balance_paid_at",
  recordFail.status === 500 &&
    !acknowledged(recordFail) &&
    paymentCount("heldbal_record_fail") === "0" &&
    balancePaidAt(bookingRecordFail) === "NULL" &&
    bookingStatus(bookingRecordFail) === "confirmed",
  `${recordFail.status} ${JSON.stringify(recordFail.body)} ${paymentCount("heldbal_record_fail")} ${balancePaidAt(bookingRecordFail)}`,
);
must(`grant insert, update on public.payments to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`drop function public.assert_payment_amount_identity(text, integer)`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const missingPaystack = await paystackBalance({
  bookingId: bookingFirst,
  reference: "heldbal_first_time",
});
const missingFirst = await paystackBalance({
  bookingId: bookingRecordFail,
  reference: "heldbal_missing_assert",
});
const missingStripe = await stripeDepositRetry();
check(
  "missing amount assertion makes Paystack and Stripe return HTTP 500",
  missingPaystack.status === 500 &&
    missingFirst.status === 500 &&
    missingStripe.status === 500 &&
    !acknowledged(missingPaystack) &&
    !acknowledged(missingFirst) &&
    !acknowledged(missingStripe) &&
    paymentState("heldbal_first_time") === `${bookingFirst} paystack ${BALANCE_CENTS} NULL paid` &&
    paymentCount("heldbal_missing_assert") === "0" &&
    balancePaidAt(bookingRecordFail) === "NULL" &&
    paymentState("held_stage36_stripe_deposit") === `${bookingStripe} stripe 3000 allocated paid` &&
    balancePaidAt(bookingStripe) === "NULL",
  `${missingPaystack.status} ${JSON.stringify(missingPaystack.body)} ${missingFirst.status} ${JSON.stringify(missingFirst.body)} ${missingStripe.status} ${JSON.stringify(missingStripe.body)}`,
);

check("040 restores the amount assertion", psqlFile(migration040).status === 0, psqlFile(migration040).stderr);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`revoke execute on function public.assert_payment_amount_identity(text, integer) from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const deniedPaystack = await paystackBalance({
  bookingId: bookingFirst,
  reference: "heldbal_first_time",
});
const deniedFirst = await paystackBalance({
  bookingId: bookingRecordFail,
  reference: "heldbal_denied_assert",
});
const deniedStripe = await stripeDepositRetry();
check(
  "permission denied on amount verification makes Paystack and Stripe return HTTP 500",
  deniedPaystack.status === 500 &&
    deniedFirst.status === 500 &&
    deniedStripe.status === 500 &&
    !acknowledged(deniedPaystack) &&
    !acknowledged(deniedFirst) &&
    !acknowledged(deniedStripe) &&
    paymentState("heldbal_first_time") === `${bookingFirst} paystack ${BALANCE_CENTS} NULL paid` &&
    paymentCount("heldbal_denied_assert") === "0" &&
    balancePaidAt(bookingRecordFail) === "NULL" &&
    paymentState("held_stage36_stripe_deposit") === `${bookingStripe} stripe 3000 allocated paid`,
  `${deniedPaystack.status} ${JSON.stringify(deniedPaystack.body)} ${deniedFirst.status} ${JSON.stringify(deniedFirst.body)} ${deniedStripe.status} ${JSON.stringify(deniedStripe.body)}`,
);

must(`grant execute on function public.assert_payment_amount_identity(text, integer) to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const restoredMatch = await paystackBalance({
  bookingId: bookingFirst,
  reference: "heldbal_first_time",
});
const restoredStripe = await stripeDepositRetry(3000);
const restoredFirst = await paystackBalance({
  bookingId: bookingRecordFail,
  reference: "heldbal_after_restore",
});
check(
  "matching retries still work when migration 040 is installed",
  restoredMatch.status === 200 &&
    restoredMatch.body?.ok === true &&
    restoredStripe.status === 200 &&
    restoredFirst.status === 200 &&
    restoredFirst.body?.ok === true &&
    paymentState("heldbal_first_time") === `${bookingFirst} paystack ${BALANCE_CENTS} NULL paid` &&
    identityState("heldbal_first_time") === `paystack ${bookingFirst} ${BALANCE_CENTS} payment` &&
    paymentState("held_stage36_stripe_deposit") === `${bookingStripe} stripe 3000 allocated paid` &&
    paymentState("heldbal_after_restore") === `${bookingRecordFail} paystack ${BALANCE_CENTS} NULL paid` &&
    balancePaidAt(bookingRecordFail) !== "NULL" &&
    balancePaidAt(bookingStripe) === "NULL",
  `${restoredMatch.status} ${JSON.stringify(restoredMatch.body)} ${restoredStripe.status} ${JSON.stringify(restoredStripe.body)} ${restoredFirst.status} ${JSON.stringify(restoredFirst.body)}`,
);

proxy.close();
postgrest.kill("SIGTERM");
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage36"]);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "alter role authenticator login password 'stage32'"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.6 security checks passed");
