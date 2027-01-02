/**
 * Stage 3.8 Held plan-payment webhook integrity checks.
 * Invokes the real Paystack webhook handler against local PostgREST.
 * Stripe checkout has no Held plan webhook. Does not call production.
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
  "041_held_plan_payment.sql",
].map((name) => join(root, "supabase/migrations", name));
const migration040 = join(root, "supabase/migrations/040_immutable_payment_amount.sql");
const migration041 = migrations[migrations.length - 1];

const PAYSTACK_SECRET = "sk_test_stage38_paystack_secret_key";
const STRIPE_SECRET = "sk_test_stage38_stripe_secret_key";
const STRIPE_WEBHOOK_SECRET = "whsec_stage38_test_secret";
const ANON_KEY = "stage38-anon-key-must-be-longer-than-20";
const SERVICE_KEY = "stage38-service-role-key-longer-than-20";
const PLAN_CENTS = 1200;
const NEXT_PAYMENT = "2028-03-01T00:00:00.000Z";

let failed = 0;
function check(name, ok, detail = "") {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`fail  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function psql(sql, db = "held_stage38") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
    { encoding: "utf8" },
  );
}
function psqlFile(file, db = "held_stage38") {
  return spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file],
    { encoding: "utf8" },
  );
}
function must(sql, db = "held_stage38") {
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
  "note  Stripe checkout has no Held plan webhook path. Plan coverage uses the Paystack webhook and shared fulfillHeldPlan().",
);

spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage38"]);
must("create database held_stage38", "postgres");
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
    create role authenticator noinherit login password 'stage38';
  end if;
end $$;
alter role authenticator login password 'stage38';
grant service_role to authenticator;
create table public.profiles (
  id uuid primary key,
  display_name text,
  plan_status text,
  plan_expires_at timestamptz,
  plan_tier text,
  plan_interval text,
  review_ask_sent_at timestamptz,
  updated_at timestamptz,
  paystack_customer_code text,
  paystack_subscription_code text,
  paystack_email_token text
);
create table public.profile_secrets (
  vendor_id uuid primary key references public.profiles (id),
  google_refresh_token text,
  zoom_refresh_token text,
  paystack_customer_code text,
  paystack_subscription_code text,
  paystack_email_token text,
  updated_at timestamptz not null default now()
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
grant select, insert, update on public.held_plan_payments to service_role;
grant select, insert on public.payment_reference_identity to service_role;
grant select on public.services to service_role;
grant select, update on public.profiles to service_role;
grant select, insert, update on public.profile_secrets to service_role;
grant usage on schema public to service_role;
`);

const vendor = randomUUID();
const otherVendor = randomUUID();
const unknownVendor = randomUUID();
const legacyVendor = randomUUID();
const bookingStripe = randomUUID();
const serviceId = randomUUID();

must(`
insert into profiles (id, display_name, plan_status, plan_tier, plan_interval, plan_expires_at, paystack_customer_code)
values
  ('${vendor}', 'Vendor', 'active', 'free', null, '2099-12-31 00:00:00+00', null),
  ('${otherVendor}', 'Other', 'active', 'free', null, '2099-12-31 00:00:00+00', null),
  ('${legacyVendor}', 'Legacy', 'active', 'free', null, '2099-12-31 00:00:00+00', 'CUS_legacy_vendor');
insert into profile_secrets (vendor_id, paystack_customer_code)
values
  ('${vendor}', 'CUS_vendor'),
  ('${otherVendor}', 'CUS_other_vendor');
insert into services (id, vendor_id, name, duration_min, price_cents)
values ('${serviceId}', '${vendor}', 'Cut', 60, 10000);
insert into bookings (id, vendor_id, service_id, starts_at, ends_at, status, deposit_cents)
values ('${bookingStripe}', '${vendor}', '${serviceId}', '2028-01-12 10:00+00', '2028-01-12 11:00+00', 'confirmed', 3000);
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values ('${bookingStripe}', 'held_stage38_stripe_deposit', 3000, 'paid', 'stripe', 'allocated');
`);

function planState(id) {
  return must(`
    select plan_status || ' ' || coalesce(plan_tier, 'NULL') || ' ' || coalesce(plan_interval, 'NULL') || ' ' || coalesce(plan_expires_at::text, 'NULL')
    from profiles where id = '${id}'
  `);
}
function planPaymentState(reference) {
  return must(`
    select provider || ' ' || coalesce(vendor_id::text, 'NULL') || ' ' || amount_cents || ' ' || outcome || ' ' || reconciliation_status
    from held_plan_payments where provider_reference = '${reference}'
  `);
}
function planPaymentCount(reference) {
  return must(`select count(*) from held_plan_payments where provider_reference = '${reference}'`);
}
function planPaymentMeta(reference) {
  return must(`
    select coalesce(metadata->>'original_vendor_id', 'NULL') || ' ' ||
           coalesce(metadata->>'original_interval', 'NULL') || ' ' ||
           coalesce(metadata->>'original_tier', 'NULL') || ' ' ||
           coalesce(metadata->>'reason', 'NULL')
    from held_plan_payments where provider_reference = '${reference}'
  `);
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
  "/tmp/held-stage38-postgrest.conf",
  `db-uri = "postgres://authenticator:stage38@127.0.0.1:5432/held_stage38"
db-schemas = "public"
db-anon-role = "service_role"
server-port = 54341
`,
);
const postgrest = spawn("/tmp/postgrest", ["/tmp/held-stage38-postgrest.conf"], {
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
  "req", "-x509", "-newkey", "rsa:2048", "-keyout", "/tmp/held-stage38-key.pem",
  "-out", "/tmp/held-stage38-cert.pem", "-days", "1", "-nodes",
  "-subj", "/CN=127.0.0.1",
]);

await waitForPort(54341);

const proxy = createServer(
  {
    key: readFileSync("/tmp/held-stage38-key.pem"),
    cert: readFileSync("/tmp/held-stage38-cert.pem"),
  },
  (req, res) => {
    const path = (req.url || "/").replace(/^\/rest\/v1/, "") || "/";
    const headers = { ...req.headers, host: "127.0.0.1:54341" };
    delete headers.authorization;
    delete headers.apikey;
    const upstream = httpRequest(
      { host: "127.0.0.1", port: 54341, path, method: req.method, headers },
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
await new Promise((resolve) => proxy.listen(54342, "127.0.0.1", resolve));

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://127.0.0.1:54342";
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

async function paystackPlan({
  reference,
  vendorId,
  amount = PLAN_CENTS,
  interval = "monthly",
  tier = "pro",
  customerCode,
  includePlanMeta = true,
  omitIntervalTier = false,
}) {
  const metadata = { kind: "held_plan" };
  if (includePlanMeta) {
    if (vendorId) metadata.vendor_id = vendorId;
    if (!omitIntervalTier) {
      if (interval) metadata.interval = interval;
      if (tier) metadata.tier = tier;
    }
  }
  return readJson(
    await paystackPost(
      paystackRequest({
        event: "charge.success",
        data: {
          status: "success",
          amount,
          reference,
          next_payment_date: NEXT_PAYMENT,
          metadata,
          customer: customerCode ? { customer_code: customerCode } : undefined,
        },
      }),
    ),
  );
}

async function stripeUnclassified(amount = 3000) {
  return readJson(
    await stripePost(
      stripeRequest({
        id: `evt_stage38_${amount}_${Date.now()}`,
        object: "event",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "held_stage38_stripe_no_plan",
            object: "checkout.session",
            payment_status: "paid",
            amount_total: amount,
            metadata: { kind: "held_plan", vendor_id: vendor },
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
        id: `evt_stage38_deposit_${amount}_${Date.now()}`,
        object: "event",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "held_stage38_stripe_deposit",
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

const vendorBefore = planState(vendor);
const otherBefore = planState(otherVendor);

const success = await paystackPlan({
  reference: "hp_stage38_success",
  vendorId: vendor,
});
const successExpiry = planState(vendor);
check(
  "successful plan payment with valid vendor activates the correct plan and records the payment",
  success.status === 200 &&
    success.body?.ok === true &&
    planState(vendor).startsWith("active pro monthly") &&
    planState(vendor).includes("2028-03-01") &&
    planState(otherVendor) === otherBefore &&
    planPaymentState("hp_stage38_success") === `paystack ${vendor} ${PLAN_CENTS} activated resolved` &&
    identityState("hp_stage38_success") === `paystack ${vendor} ${PLAN_CENTS} plan`,
  `${success.status} ${JSON.stringify(success.body)} ${planState(vendor)} ${planPaymentState("hp_stage38_success")}`,
);

const retry = await paystackPlan({
  reference: "hp_stage38_success",
  vendorId: vendor,
});
check(
  "matching webhook retry does not duplicate or extend the plan incorrectly",
  retry.status === 200 &&
    retry.body?.ok === true &&
    planPaymentCount("hp_stage38_success") === "1" &&
    planState(vendor) === successExpiry &&
    planPaymentState("hp_stage38_success") === `paystack ${vendor} ${PLAN_CENTS} activated resolved`,
  `${retry.status} ${JSON.stringify(retry.body)} ${planState(vendor)} ${successExpiry}`,
);

const permanent = await paystackPlan({
  reference: "hp_stage38_bad_amount",
  vendorId: vendor,
  amount: 100,
});
check(
  "permanent plan fulfillment failure is durably recorded before HTTP 200",
  permanent.status === 200 &&
    permanent.body?.unresolved === true &&
    planPaymentState("hp_stage38_bad_amount") === `paystack ${vendor} 100 unresolved open` &&
    identityState("hp_stage38_bad_amount") === `paystack ${vendor} 100 plan` &&
    planState(vendor) === successExpiry,
  `${permanent.status} ${JSON.stringify(permanent.body)} ${planPaymentState("hp_stage38_bad_amount")} ${planState(vendor)}`,
);

const missingVendor = await paystackPlan({
  reference: "hp_stage38_missing_vendor",
  vendorId: null,
});
check(
  "missing vendor ID does not return success without durable unresolved-payment recording",
  missingVendor.status === 200 &&
    missingVendor.body?.unresolved === true &&
    planPaymentState("hp_stage38_missing_vendor") === `paystack NULL ${PLAN_CENTS} unresolved open` &&
    identityState("hp_stage38_missing_vendor") === `paystack NULL ${PLAN_CENTS} plan` &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${missingVendor.status} ${JSON.stringify(missingVendor.body)} ${planPaymentState("hp_stage38_missing_vendor")}`,
);

const unknown = await paystackPlan({
  reference: "hp_stage38_unknown_vendor",
  vendorId: unknownVendor,
  customerCode: "CUS_other_vendor",
});
check(
  "unknown vendor does not activate another vendor's plan",
  unknown.status === 500 &&
    !acknowledged(unknown) &&
    planPaymentCount("hp_stage38_unknown_vendor") === "0" &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${unknown.status} ${JSON.stringify(unknown.body)} ${planState(otherVendor)}`,
);

const unknownNoCustomer = await paystackPlan({
  reference: "hp_stage38_unknown_vendor_only",
  vendorId: unknownVendor,
});
check(
  "unknown vendor without a matching customer code is recorded unresolved",
  unknownNoCustomer.status === 200 &&
    unknownNoCustomer.body?.unresolved === true &&
    planPaymentState("hp_stage38_unknown_vendor_only") === `paystack ${unknownVendor} ${PLAN_CENTS} unresolved open` &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${unknownNoCustomer.status} ${JSON.stringify(unknownNoCustomer.body)} ${planPaymentState("hp_stage38_unknown_vendor_only")}`,
);

const missingMeta = await paystackPlan({
  reference: "hp_stage38_missing_meta",
  includePlanMeta: false,
});
check(
  "missing plan metadata is handled safely",
  missingMeta.status === 200 &&
    missingMeta.body?.unresolved === true &&
    planPaymentState("hp_stage38_missing_meta") === `paystack NULL ${PLAN_CENTS} unresolved open` &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${missingMeta.status} ${JSON.stringify(missingMeta.body)} ${planPaymentState("hp_stage38_missing_meta")}`,
);

const missingIntervalTier = await paystackPlan({
  reference: "hp_stage38_missing_interval_tier",
  vendorId: vendor,
  omitIntervalTier: true,
});
check(
  "missing interval and tier metadata records unresolved and leaves the vendor plan unchanged",
  missingIntervalTier.status === 200 &&
    missingIntervalTier.body?.unresolved === true &&
    planPaymentState("hp_stage38_missing_interval_tier") === `paystack ${vendor} ${PLAN_CENTS} unresolved open` &&
    planPaymentMeta("hp_stage38_missing_interval_tier") === `${vendor} NULL NULL missing_plan_metadata` &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${missingIntervalTier.status} ${JSON.stringify(missingIntervalTier.body)} ${planPaymentMeta("hp_stage38_missing_interval_tier")} ${planState(vendor)}`,
);

const invalidInterval = await paystackPlan({
  reference: "hp_stage38_invalid_interval",
  vendorId: vendor,
  interval: "weekly",
  tier: "pro",
});
const invalidTier = await paystackPlan({
  reference: "hp_stage38_invalid_tier",
  vendorId: vendor,
  interval: "monthly",
  tier: "enterprise",
});
const inconsistentMeta = await paystackPlan({
  reference: "hp_stage38_inconsistent_meta",
  vendorId: vendor,
  interval: "yearly",
  tier: "pro",
});
check(
  "invalid or inconsistent interval and tier metadata records unresolved and does not activate the plan",
  invalidInterval.status === 200 &&
    invalidTier.status === 200 &&
    inconsistentMeta.status === 200 &&
    invalidInterval.body?.unresolved === true &&
    invalidTier.body?.unresolved === true &&
    inconsistentMeta.body?.unresolved === true &&
    planPaymentState("hp_stage38_invalid_interval") === `paystack ${vendor} ${PLAN_CENTS} unresolved open` &&
    planPaymentState("hp_stage38_invalid_tier") === `paystack ${vendor} ${PLAN_CENTS} unresolved open` &&
    planPaymentState("hp_stage38_inconsistent_meta") === `paystack ${vendor} ${PLAN_CENTS} unresolved open` &&
    planPaymentMeta("hp_stage38_invalid_interval") === `${vendor} weekly pro invalid_plan_metadata` &&
    planPaymentMeta("hp_stage38_invalid_tier") === `${vendor} monthly enterprise invalid_plan_metadata` &&
    planPaymentMeta("hp_stage38_inconsistent_meta") === `${vendor} yearly pro inconsistent_plan_metadata` &&
    planState(vendor) === successExpiry,
  `${invalidInterval.status} ${invalidTier.status} ${inconsistentMeta.status} ${planPaymentMeta("hp_stage38_invalid_interval")} ${planPaymentMeta("hp_stage38_invalid_tier")} ${planPaymentMeta("hp_stage38_inconsistent_meta")}`,
);

const customerConflict = await paystackPlan({
  reference: "hp_stage38_customer_conflict",
  vendorId: vendor,
  customerCode: "CUS_other_vendor",
});
check(
  "metadata vendor conflicting with the stored customer-code vendor is rejected",
  customerConflict.status === 500 &&
    !acknowledged(customerConflict) &&
    planPaymentCount("hp_stage38_customer_conflict") === "0" &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${customerConflict.status} ${JSON.stringify(customerConflict.body)} ${planState(otherVendor)}`,
);

must(`revoke select on public.profile_secrets from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const secretsDenied = await paystackPlan({
  reference: "hp_stage38_secrets_denied",
  vendorId: vendor,
  customerCode: "CUS_vendor",
});
check(
  "permission denied on profile_secrets returns HTTP 500 and does not activate a plan",
  secretsDenied.status === 500 &&
    !acknowledged(secretsDenied) &&
    planPaymentCount("hp_stage38_secrets_denied") === "0" &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${secretsDenied.status} ${JSON.stringify(secretsDenied.body)} ${planPaymentCount("hp_stage38_secrets_denied")}`,
);
must(`grant select on public.profile_secrets to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`drop table public.profile_secrets`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const legacyFallback = await paystackPlan({
  reference: "hp_stage38_legacy_fallback",
  vendorId: legacyVendor,
  customerCode: "CUS_legacy_vendor",
});
check(
  "genuine missing profile_secrets table uses the supported legacy fallback",
  legacyFallback.status === 200 &&
    legacyFallback.body?.ok === true &&
    planState(legacyVendor).startsWith("active pro monthly") &&
    planPaymentState("hp_stage38_legacy_fallback") === `paystack ${legacyVendor} ${PLAN_CENTS} activated resolved` &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${legacyFallback.status} ${JSON.stringify(legacyFallback.body)} ${planState(legacyVendor)} ${planPaymentState("hp_stage38_legacy_fallback")}`,
);

must(`revoke select on public.profiles from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const legacyDenied = await paystackPlan({
  reference: "hp_stage38_legacy_denied",
  vendorId: vendor,
  customerCode: "CUS_legacy_vendor",
});
check(
  "permission denied on legacy profile lookup returns HTTP 500 and does not activate a plan",
  legacyDenied.status === 500 &&
    !acknowledged(legacyDenied) &&
    planPaymentCount("hp_stage38_legacy_denied") === "0" &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore &&
    planState(legacyVendor).startsWith("active pro monthly"),
  `${legacyDenied.status} ${JSON.stringify(legacyDenied.body)} ${planPaymentCount("hp_stage38_legacy_denied")}`,
);
must(`grant select on public.profiles to service_role`);
must(`
create table public.profile_secrets (
  vendor_id uuid primary key references public.profiles (id),
  google_refresh_token text,
  zoom_refresh_token text,
  paystack_customer_code text,
  paystack_subscription_code text,
  paystack_email_token text,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profile_secrets to service_role;
insert into profile_secrets (vendor_id, paystack_customer_code)
values
  ('${vendor}', 'CUS_vendor'),
  ('${otherVendor}', 'CUS_other_vendor');
`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`revoke select on public.profile_secrets from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const lookupUnavailable = await paystackPlan({
  reference: "hp_stage38_lookup_unavailable",
  vendorId: vendor,
  customerCode: "CUS_vendor",
});
check(
  "database lookup unavailable must not activate any plan",
  lookupUnavailable.status === 500 &&
    !acknowledged(lookupUnavailable) &&
    planPaymentCount("hp_stage38_lookup_unavailable") === "0" &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${lookupUnavailable.status} ${JSON.stringify(lookupUnavailable.body)} ${planPaymentCount("hp_stage38_lookup_unavailable")}`,
);
must(`grant select on public.profile_secrets to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`revoke execute on function public.record_held_plan_payment(text, text, integer, uuid, text, text, timestamptz, text, jsonb) from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const recordFail = await paystackPlan({
  reference: "hp_stage38_record_fail",
  vendorId: vendor,
});
check(
  "database recording failure returns HTTP 500",
  recordFail.status === 500 &&
    !acknowledged(recordFail) &&
    planPaymentCount("hp_stage38_record_fail") === "0" &&
    planState(vendor) === successExpiry,
  `${recordFail.status} ${JSON.stringify(recordFail.body)} ${planPaymentCount("hp_stage38_record_fail")}`,
);
must(`grant execute on function public.record_held_plan_payment(text, text, integer, uuid, text, text, timestamptz, text, jsonb) to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`drop function public.assert_payment_amount_identity(text, integer)`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const missingAssert = await paystackPlan({
  reference: "hp_stage38_success",
  vendorId: vendor,
});
const missingStripe = await stripeDepositRetry();
check(
  "missing amount-identity assertion returns HTTP 500",
  missingAssert.status === 500 &&
    missingStripe.status === 500 &&
    !acknowledged(missingAssert) &&
    !acknowledged(missingStripe) &&
    planPaymentState("hp_stage38_success") === `paystack ${vendor} ${PLAN_CENTS} activated resolved` &&
    planState(vendor) === successExpiry,
  `${missingAssert.status} ${JSON.stringify(missingAssert.body)} ${missingStripe.status} ${JSON.stringify(missingStripe.body)}`,
);

check("040 restores the amount assertion", psqlFile(migration040).status === 0, psqlFile(migration040).stderr);
check("041 restores plan payment identity after 040", psqlFile(migration041).status === 0, psqlFile(migration041).stderr);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

must(`revoke execute on function public.assert_payment_amount_identity(text, integer) from service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));
const denied = await paystackPlan({
  reference: "hp_stage38_success",
  vendorId: vendor,
});
const deniedStripe = await stripeDepositRetry();
check(
  "permission denied during identity verification returns HTTP 500",
  denied.status === 500 &&
    deniedStripe.status === 500 &&
    !acknowledged(denied) &&
    !acknowledged(deniedStripe) &&
    planPaymentState("hp_stage38_success") === `paystack ${vendor} ${PLAN_CENTS} activated resolved` &&
    planState(vendor) === successExpiry,
  `${denied.status} ${JSON.stringify(denied.body)} ${deniedStripe.status} ${JSON.stringify(deniedStripe.body)}`,
);
must(`grant execute on function public.assert_payment_amount_identity(text, integer) to service_role`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const amountMismatch = await paystackPlan({
  reference: "hp_stage38_success",
  vendorId: vendor,
  amount: 9900,
});
const vendorMismatch = await paystackPlan({
  reference: "hp_stage38_success",
  vendorId: otherVendor,
});
must(`
insert into payments (booking_id, stripe_id, amount_cents, status, provider, fulfillment_status)
values ('${bookingStripe}', 'hp_stage38_booking_ref', ${PLAN_CENTS}, 'paid', 'paystack', 'allocated');
`);
const referenceMismatch = await paystackPlan({
  reference: "hp_stage38_booking_ref",
  vendorId: vendor,
});
check(
  "amount, provider-reference, or vendor identity mismatch is rejected",
  amountMismatch.status === 500 &&
    vendorMismatch.status === 500 &&
    referenceMismatch.status === 500 &&
    !acknowledged(amountMismatch) &&
    !acknowledged(vendorMismatch) &&
    !acknowledged(referenceMismatch) &&
    planPaymentState("hp_stage38_success") === `paystack ${vendor} ${PLAN_CENTS} activated resolved` &&
    planPaymentCount("hp_stage38_booking_ref") === "0" &&
    planState(vendor) === successExpiry &&
    planState(otherVendor) === otherBefore,
  `${amountMismatch.status} ${vendorMismatch.status} ${referenceMismatch.status} ${JSON.stringify(referenceMismatch.body)}`,
);

must(`
insert into held_plan_payments (
  provider, provider_reference, amount_cents, vendor_id, plan_interval, plan_tier,
  intended_expires_at, outcome, reconciliation_status, metadata
) values
  ('paystack', 'hp_stage38_refund_pending', ${PLAN_CENTS}, '${vendor}', 'monthly', 'pro', '${NEXT_PAYMENT}', 'pending', 'refund_pending', '{"kind":"held_plan"}'),
  ('paystack', 'hp_stage38_refunded', ${PLAN_CENTS}, '${vendor}', 'monthly', 'pro', '${NEXT_PAYMENT}', 'pending', 'refunded', '{"kind":"held_plan"}'),
  ('paystack', 'hp_stage38_resolved', ${PLAN_CENTS}, '${vendor}', 'monthly', 'pro', '${NEXT_PAYMENT}', 'unresolved', 'resolved', '{"kind":"held_plan"}'),
  ('paystack', 'hp_stage38_open_unresolved', ${PLAN_CENTS}, '${vendor}', 'monthly', 'pro', '${NEXT_PAYMENT}', 'unresolved', 'open', '{"kind":"held_plan"}');
`);
reloadSchema();
await new Promise((resolve) => setTimeout(resolve, 300));

const refundPendingRetry = await paystackPlan({
  reference: "hp_stage38_refund_pending",
  vendorId: vendor,
});
const refundedRetry = await paystackPlan({
  reference: "hp_stage38_refunded",
  vendorId: vendor,
});
const resolvedRetry = await paystackPlan({
  reference: "hp_stage38_resolved",
  vendorId: vendor,
});
const unresolvedRetry = await paystackPlan({
  reference: "hp_stage38_open_unresolved",
  vendorId: vendor,
});
check(
  "refunded, refund_pending, resolved, and other protected states remain unchanged",
  refundPendingRetry.status === 200 &&
    refundedRetry.status === 200 &&
    resolvedRetry.status === 200 &&
    unresolvedRetry.status === 200 &&
    refundPendingRetry.body?.unchanged === true &&
    refundedRetry.body?.unchanged === true &&
    resolvedRetry.body?.unchanged === true &&
    unresolvedRetry.body?.unresolved === true &&
    planPaymentState("hp_stage38_refund_pending") === `paystack ${vendor} ${PLAN_CENTS} pending refund_pending` &&
    planPaymentState("hp_stage38_refunded") === `paystack ${vendor} ${PLAN_CENTS} pending refunded` &&
    planPaymentState("hp_stage38_resolved") === `paystack ${vendor} ${PLAN_CENTS} unresolved resolved` &&
    planPaymentState("hp_stage38_open_unresolved") === `paystack ${vendor} ${PLAN_CENTS} unresolved open` &&
    planState(vendor) === successExpiry,
  `${refundPendingRetry.status} ${refundedRetry.status} ${resolvedRetry.status} ${unresolvedRetry.status} ${JSON.stringify(refundPendingRetry.body)} ${planPaymentState("hp_stage38_refund_pending")}`,
);

const concurrent = await Promise.all([
  paystackPlan({ reference: "hp_stage38_concurrent", vendorId: vendor }),
  paystackPlan({ reference: "hp_stage38_concurrent", vendorId: vendor }),
]);
const concurrentExpiry = planState(vendor);
check(
  "concurrent matching webhook deliveries do not create duplicate or inconsistent plan records",
  concurrent.every((result) => result.status === 200 && result.body?.ok === true) &&
    planPaymentCount("hp_stage38_concurrent") === "1" &&
    planPaymentState("hp_stage38_concurrent") === `paystack ${vendor} ${PLAN_CENTS} activated resolved` &&
    identityState("hp_stage38_concurrent") === `paystack ${vendor} ${PLAN_CENTS} plan` &&
    concurrentExpiry.startsWith("active pro monthly") &&
    concurrentExpiry.includes("2028-03-01") &&
    planState(otherVendor) === otherBefore,
  `${JSON.stringify(concurrent)} ${planPaymentState("hp_stage38_concurrent")} ${concurrentExpiry}`,
);

const stripePlan = await stripeUnclassified();
check(
  "Stripe checkout has no Held plan fulfillment path and does not activate a vendor plan",
  stripePlan.status === 200 &&
    stripePlan.body?.orphan === true &&
    planState(vendor) === concurrentExpiry &&
    planState(otherVendor) === otherBefore &&
    must(`select count(*) from held_plan_payments where provider = 'stripe'`) === "0" &&
    must(`select reconciliation_status from orphan_payments where provider_reference = 'held_stage38_stripe_no_plan'`) === "open",
  `${stripePlan.status} ${JSON.stringify(stripePlan.body)} ${planState(vendor)}`,
);

check(
  "booking vendor plan state started from the seeded free plan",
  vendorBefore.startsWith("active free"),
  vendorBefore,
);

proxy.close();
postgrest.kill("SIGTERM");
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "drop database if exists held_stage38"]);
spawnSync("sudo", ["-u", "postgres", "psql", "-c", "alter role authenticator login password 'stage32'"]);

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("stage 3.8 security checks passed");
