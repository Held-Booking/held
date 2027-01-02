/**
 * Stage 3.5 fail-closed payment amount verification checks.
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
const migration040 = migrations[migrations.length - 1];

const PAYSTACK_SECRET = "sk_test_stage35_paystack_secret_key";
const STRIPE_SECRET = "sk_test_stage35_stripe_secret_key";
const STRIPE_WEBHOOK_SECRET = "whsec_stage35_test_secret";
const ANON_KEY = "stage35-anon-key-must-be-longer-than-20";
const SERVICE_KEY = "stage35-service-role-key-longer-than-20";

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage35") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage35") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage35") {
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

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage35"]);
must("create database held_stage35", "postgres");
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
    create role authenticator noinherit login password 'stage35';
  end if;
end $$;
alter role authenticator login password 'stage35';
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

must(`
grant select, insert, update on public.bookings to service_role;
grant select, insert, update on public.payments to service_role;
grant select, insert, update on public.orphan_payments to service_role;
grant select, insert on public.payment_reference_identity to service_role;
grant usage on schema public to service_role;
`);

const vendor = randomUUID();
const bookingA = randomUUID();
const bookingC = randomUUID();
const missingOrphanBooking = randomUUID();
must(`
insert into bookings (id, vendor_id, starts_at, ends_at, status, deposit_cents)
values
  ('${bookingA}', '${vendor}', '2027-11-01 10:00+00', '2027-11-01 11:00+00', 'pending', 3000),
  ('${bookingC}', '${vendor}', '2027-11-02 10:00+00', '2027-11-02 11:00+00', 'confirmed', 3000);
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values
  ('${bookingA}', 'held_failclosed_paystack', 3100, 'paid', 'paystack', 'cancelled'),
  ('${bookingC}', 'held_failclosed_stripe', 3000, 'paid', 'stripe', 'refund_pending');
select public.record_orphan_payment('paystack', 'held_failclosed_orphan', 4200, '${missingOrphanBooking}'::uuid, '{"reason":"seed"}'::jsonb);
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
  return must(`select status from bookings where id = '${id}'`);
}
function reloadSchema() {
  must(`notify pgrst, 'reload schema'`);
}

writeFileSync(
  "/tmp/held-stage35-postgrest.conf",
  `db-uri = "postgres://authenticator:stage35@127.0.0.1:5432/held_stage35"
db-schemas = "public"
db-anon-role = "service_role"
server-port = 54335
`,
);
const postgrest = spawn("/tmp/postgrest", ["/tmp/held-stage35-postgrest.conf"], {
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
  "req", "-x509", "-newkey", "rsa:2048", "-keyout", "/tmp/held-stage35-key.pem",
  "-out", "/tmp/held-stage35-cert.pem", "-days", "1", "-nodes",
  "-subj", "/CN=127.0.0.1",
]);

await waitForPort(54335);

const proxy = createServer(
  {
    key: readFileSync("/tmp/held-stage35-key.pem"),
    cert: readFileSync("/tmp/held-stage35-cert.pem"),
  },
  (req, res) => {
    const path = (req.url || "/").replace(/^\/rest\/v1/, "") || "/";
    const headers = { ...req.headers, host: "127.0.0.1:54335" };
    delete headers.authorization;
    delete headers.apikey;
    const upstream = httpRequest(
      { host: "127.0.0.1", port: 54335, path, method: req.method, headers },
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
await new Promise((resolve) => proxy.listen(54336, "127.0.0.1", resolve));

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://127.0.0.1:54336";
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

async function paystackRetry(amount = 3100) {
  return readJson(
    await paystackPost(
      paystackRequest({
        event: "charge.success",
        data: {
          status: "success",
          amount,
          reference: "held_failclosed_paystack",
          metadata: { booking_id: bookingA },
        },
      }),
    ),
  );
}

async function stripeRetry(amount = 3000) {
  return readJson(
    await stripePost(
      stripeRequest({
        id: `evt_failclosed_${amount}_${Date.now()}`,
        object: "event",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "held_failclosed_stripe",
            object: "checkout.session",
            payment_status: "paid",
            amount_total: amount,
            metadata: { booking_id: bookingC },
          },
        },
      }),
    ),
  );
}

must(`drop function public.assert_payment_amount_identity(text, integer)`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const missingPaystack = await paystackRetry();
const missingStripe = await stripeRetry();
check(
  "unavailable amount assertion makes Paystack and Stripe return HTTP 500",
  missingPaystack.status === 500 &&
    missingStripe.status === 500 &&
    !acknowledged(missingPaystack) &&
    !acknowledged(missingStripe) &&
    paymentState("held_failclosed_paystack") === `${bookingA} paystack 3100 cancelled` &&
    paymentState("held_failclosed_stripe") === `${bookingC} stripe 3000 refund_pending` &&
    bookingStatus(bookingA) === "pending" &&
    bookingStatus(bookingC) === "confirmed",
  `${missingPaystack.status} ${JSON.stringify(missingPaystack.body)} ${missingStripe.status} ${JSON.stringify(missingStripe.body)}`,
);

check("040 restores the amount assertion", psqlFile(migration040).status === 0, psqlFile(migration040).stderr);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`revoke execute on function public.assert_payment_amount_identity(text, integer) from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const deniedPaystack = await paystackRetry();
const deniedStripe = await stripeRetry();
check(
  "permission denied on amount verification makes Paystack and Stripe return HTTP 500",
  deniedPaystack.status === 500 &&
    deniedStripe.status === 500 &&
    !acknowledged(deniedPaystack) &&
    !acknowledged(deniedStripe) &&
    paymentState("held_failclosed_paystack") === `${bookingA} paystack 3100 cancelled` &&
    paymentState("held_failclosed_stripe") === `${bookingC} stripe 3000 refund_pending`,
  `${deniedPaystack.status} ${JSON.stringify(deniedPaystack.body)} ${deniedStripe.status} ${JSON.stringify(deniedStripe.body)}`,
);

must(`grant execute on function public.assert_payment_amount_identity(text, integer) to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const mismatchPaystack = await paystackRetry(1);
const mismatchStripe = await stripeRetry(1);
check(
  "a genuine amount mismatch still returns HTTP 500",
  mismatchPaystack.status === 500 &&
    mismatchStripe.status === 500 &&
    !acknowledged(mismatchPaystack) &&
    !acknowledged(mismatchStripe) &&
    paymentState("held_failclosed_paystack") === `${bookingA} paystack 3100 cancelled` &&
    paymentState("held_failclosed_stripe") === `${bookingC} stripe 3000 refund_pending` &&
    orphanState("held_failclosed_orphan") === `paystack 4200 ${missingOrphanBooking} open`,
  `${mismatchPaystack.status} ${JSON.stringify(mismatchPaystack.body)} ${mismatchStripe.status} ${JSON.stringify(mismatchStripe.body)}`,
);

const matchPaystack = await paystackRetry(3100);
const matchStripe = await stripeRetry(3000);
const matchOrphan = await readJson(
  await paystackPost(
    paystackRequest({
      event: "charge.success",
      data: {
        status: "success",
        amount: 4200,
        reference: "held_failclosed_orphan",
        metadata: { booking_id: missingOrphanBooking },
      },
    }),
  ),
);
check(
  "matching retries return HTTP 200 when migration 040 is installed",
  matchPaystack.status === 200 &&
    matchStripe.status === 200 &&
    matchOrphan.status === 200 &&
    paymentState("held_failclosed_paystack") === `${bookingA} paystack 3100 cancelled` &&
    paymentState("held_failclosed_stripe") === `${bookingC} stripe 3000 refund_pending` &&
    orphanState("held_failclosed_orphan") === `paystack 4200 ${missingOrphanBooking} open` &&
    bookingStatus(bookingA) === "pending" &&
    bookingStatus(bookingC) === "confirmed",
  `${matchPaystack.status} ${JSON.stringify(matchPaystack.body)} ${matchStripe.status} ${JSON.stringify(matchStripe.body)} ${matchOrphan.status}`,
);

proxy.close();
postgrest.kill("SIGTERM");
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage35"]);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "alter role authenticator login password 'stage32'"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.5 security checks passed");
