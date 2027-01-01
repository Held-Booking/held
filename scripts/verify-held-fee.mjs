/**
 * Scenario checks for calculateHeldFeeCents (Free 5% / Pro 0%).
 * Run: npx tsx scripts/verify-held-fee.mjs
 */
import {
  calculateHeldFeeCents,
  effectivePlanTier,
  HELD_PLATFORM_FEE_PERCENT,
  planFromAmount,
} from "../src/lib/plan.ts";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const free = {
  plan_tier: "free",
  plan_status: "active",
  plan_expires_at: "2099-12-31T00:00:00.000Z",
};
const pro = {
  plan_tier: "pro",
  plan_status: "active",
  plan_expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
};
const expiredPro = {
  plan_tier: "pro",
  plan_status: "canceled",
  plan_expires_at: new Date(Date.now() - 86400000).toISOString(),
};
const legacyGrowth = {
  plan_tier: "growth",
  plan_status: "active",
  plan_expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
};
const trialing = {
  plan_tier: "growth",
  plan_status: "trialing",
  plan_expires_at: new Date(Date.now() + 86400000 * 7).toISOString(),
};

// Scenario 1 — Free $100
{
  const r = calculateHeldFeeCents(10000, free);
  assert(r.feePercent === 5, "S1 percent");
  assert(r.feeCents === 500, `S1 fee got ${r.feeCents}`);
  assert(r.netCents === 9500, "S1 net");
}

// Scenario 2 — Pro $100
{
  const r = calculateHeldFeeCents(10000, pro);
  assert(r.feePercent === 0, "S2 percent");
  assert(r.feeCents === 0, "S2 fee");
  assert(r.netCents === 10000, "S2 net");
}

// Scenario 3 — Free $20 deposit
{
  const r = calculateHeldFeeCents(2000, free);
  assert(r.feeCents === 100, `S3 fee got ${r.feeCents}`);
}

// Scenario 4 — Pro $20 deposit
{
  const r = calculateHeldFeeCents(2000, pro);
  assert(r.feeCents === 0, "S4 fee");
}

// Scenario 5 — Free → Pro: new calc uses Pro; historical not in scope
{
  assert(effectivePlanTier(free) === "free", "S5a");
  assert(effectivePlanTier(pro) === "pro", "S5b");
  const after = calculateHeldFeeCents(10000, pro);
  assert(after.feeCents === 0, "S5 new fee");
}

// Scenario 6 — Pro → Free after expiry
{
  assert(effectivePlanTier(expiredPro) === "free", "S6 tier");
  const r = calculateHeldFeeCents(10000, expiredPro);
  assert(r.feeCents === 500, "S6 fee");
}

// Scenario 7 — Failed payment amount 0 / no fee on zero
{
  const r = calculateHeldFeeCents(0, free);
  assert(r.feeCents === 0, "S7");
}

// Scenario 9 — Currency-agnostic percent (NGN / GHS minor units)
{
  const ngn = calculateHeldFeeCents(50_000_00, free); // ₦50,000.00 in kobo
  assert(ngn.feeCents === 2_500_00, `S9 NGN got ${ngn.feeCents}`);
  const ghs = calculateHeldFeeCents(10_000, free); // GH¢100.00
  assert(ghs.feeCents === 500, "S9 GHS");
}

// Legacy Growth live → Pro features / 0% fee
{
  assert(effectivePlanTier(legacyGrowth) === "pro", "legacy growth");
  assert(calculateHeldFeeCents(10000, legacyGrowth).feeCents === 0, "legacy fee");
}

// Legacy trial → Free (5%), never Pro
{
  assert(effectivePlanTier(trialing) === "free", "trialing is free");
  assert(calculateHeldFeeCents(10000, trialing).feeCents === 500, "trial fee");
}

assert(HELD_PLATFORM_FEE_PERCENT.free === 5, "const free");
assert(HELD_PLATFORM_FEE_PERCENT.pro === 0, "const pro");

assert(planFromAmount(1200)?.interval === "monthly", "pro monthly amount");
assert(planFromAmount(9900)?.interval === "yearly", "pro yearly amount");
assert(planFromAmount(2900)?.interval === "monthly", "legacy monthly amount");
assert(planFromAmount(23900)?.interval === "yearly", "legacy yearly amount");
assert(planFromAmount(500) === null, "under-price amount is rejected");
assert(planFromAmount(0) === null, "zero amount is rejected");

console.log("verify-held-fee: all scenarios passed");
