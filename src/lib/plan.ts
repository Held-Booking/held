import { PRICE } from "@/lib/constants";

export type PlanInterval = "monthly" | "yearly";
/** Free = $0 + platform fee. Pro = subscription + 0% Held fee. */
export type PlanTier = "free" | "pro";

export const PLAN_CURRENCY = "USD";

/** Held platform fee on successfully processed payment amounts (not processor fees). */
export const HELD_PLATFORM_FEE_PERCENT = {
  free: 5,
  pro: 0,
} as const;

export function isPlanInterval(value: string): value is PlanInterval {
  return value === "monthly" || value === "yearly";
}

export function isPlanTier(value: string): value is PlanTier {
  return value === "free" || value === "pro";
}

/**
 * Normalize DB / legacy values.
 * starter|growth → pro (paid subscribers).
 * Unknown / missing → free.
 */
export function parsePlanTier(raw: string | null | undefined): PlanTier {
  if (raw === "pro" || raw === "starter" || raw === "growth") return "pro";
  return "free";
}

export function planAmountCents(
  interval: PlanInterval,
  tier: PlanTier = "pro",
) {
  if (tier === "free") return 0;
  return interval === "yearly" ? PRICE.proYearly * 100 : PRICE.proMonthly * 100;
}

/** Map a Paystack charge amount back to tier + interval (includes legacy Growth amounts). */
export function planFromAmount(amountCents: number): {
  tier: PlanTier;
  interval: PlanInterval;
} {
  const proYear = PRICE.proYearly * 100;
  const legacyGrowthYear = 239 * 100;
  const proMonth = PRICE.proMonthly * 100;
  const legacyGrowthMonth = 29 * 100;
  if (amountCents >= legacyGrowthYear - 50 || amountCents >= proYear - 50) {
    return { tier: "pro", interval: "yearly" };
  }
  if (amountCents >= legacyGrowthMonth - 50 || amountCents >= proMonth - 50) {
    return { tier: "pro", interval: "monthly" };
  }
  if (amountCents <= 0) return { tier: "free", interval: "monthly" };
  return { tier: "pro", interval: "monthly" };
}

export function planIsLive(expiresAt?: string | null) {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() > Date.now();
}

export function planDaysLeft(expiresAt?: string | null) {
  if (!expiresAt) return 0;
  const ms = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

export function planPeriodEnd(interval: PlanInterval, from = new Date()) {
  const next = new Date(from);
  if (interval === "yearly") next.setUTCFullYear(next.getUTCFullYear() + 1);
  else next.setUTCMonth(next.getUTCMonth() + 1);
  next.setUTCDate(next.getUTCDate() + 2);
  return next;
}

/** Far-future expiry for Free accounts (deposits stay open; no subscription). */
export function freePlanExpiresAt() {
  return new Date("2099-12-31T00:00:00.000Z");
}

export type PlanProfile = {
  plan_status?: string | null;
  plan_expires_at?: string | null;
  plan_tier?: string | null;
};

/**
 * Effective commercial plan for fees and feature gates.
 * Pro only while a paid subscription period is still live.
 * Everyone else is Free (including expired Pro → Free).
 */
export function effectivePlanTier(profile?: PlanProfile | null): PlanTier {
  if (!profile) return "free";
  const stored = parsePlanTier(profile.plan_tier);
  const status = profile.plan_status ?? "active";
  // Legacy trials are Free under the new model (no paid period).
  if (status === "trialing") return "free";
  if (stored !== "pro") return "free";
  if (status === "past_due") return "free";
  if (!planIsLive(profile.plan_expires_at)) return "free";
  if (status === "canceled" && !planIsLive(profile.plan_expires_at)) return "free";
  return "pro";
}

/**
 * Authoritative Held platform fee as a percent of the amount successfully
 * processed through Held (deposit or balance), not the full service price.
 * Payment processor fees are separate and not included here.
 */
export function heldPlatformFeePercent(profile?: PlanProfile | null): number {
  return effectivePlanTier(profile) === "pro"
    ? HELD_PLATFORM_FEE_PERCENT.pro
    : HELD_PLATFORM_FEE_PERCENT.free;
}

/**
 * Held platform fee in minor units (cents) for a successfully processed amount.
 * Uses integer math to avoid float drift.
 */
export function calculateHeldFeeCents(
  amountCents: number,
  profile?: PlanProfile | null,
): { feeCents: number; feePercent: number; netCents: number } {
  const feePercent = heldPlatformFeePercent(profile);
  const safeAmount = Math.max(0, Math.round(amountCents));
  const feeCents =
    feePercent <= 0 ? 0 : Math.round((safeAmount * feePercent) / 100);
  return {
    feeCents,
    feePercent,
    netCents: Math.max(0, safeAmount - feeCents),
  };
}

/** Former Growth-gated product features → Pro (and legacy live trial mapped as Pro). */
export function planHasPro(profile?: PlanProfile | null) {
  return effectivePlanTier(profile) === "pro";
}

/** @deprecated Use planHasPro — Growth features moved onto Pro. */
export function planHasGrowth(profile?: PlanProfile | null) {
  return planHasPro(profile);
}

/** Visit and rest-due email. Any live Free or Pro page. */
export function planHasMail(profile?: PlanProfile | null) {
  if (!profile) return false;
  if (effectivePlanTier(profile) === "free") return true;
  return planIsLive(profile.plan_expires_at);
}

/**
 * Whether the public page can take new deposits.
 * Free always can (when bank is on file — checked at checkout).
 * Pro can while the paid period is live; expired Pro falls back to Free.
 */
export function planDepositsOpen(profile?: PlanProfile | null) {
  if (!profile) return false;
  return true;
}

export function heldFeeCopy() {
  const free = `Free is $0 a month with a ${HELD_PLATFORM_FEE_PERCENT.free}% Held fee on successful payments`;
  const pro = `Pro is $${PRICE.proMonthly} a month or $${PRICE.proYearly} a year with a ${HELD_PLATFORM_FEE_PERCENT.pro}% Held fee`;
  return {
    free,
    pro,
    starter: pro,
    growth: pro,
    paid: pro,
    full: `${free}. ${pro}. Payment processor fees are separate.`,
  };
}
