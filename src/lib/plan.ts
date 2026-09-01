import { PRICE } from "@/lib/constants";

export type PlanInterval = "monthly" | "yearly";
export type PlanTier = "starter" | "growth";

export const PLAN_CURRENCY = "USD";

export function isPlanInterval(value: string): value is PlanInterval {
  return value === "monthly" || value === "yearly";
}

export function isPlanTier(value: string): value is PlanTier {
  return value === "starter" || value === "growth";
}

export function parsePlanTier(raw: string | null | undefined): PlanTier {
  return raw === "growth" ? "growth" : "starter";
}

export function planAmountCents(
  interval: PlanInterval,
  tier: PlanTier = "starter",
) {
  if (tier === "growth") {
    return interval === "yearly"
      ? PRICE.growthYearly * 100
      : PRICE.growthMonthly * 100;
  }
  return interval === "yearly" ? PRICE.yearly * 100 : PRICE.monthly * 100;
}

export function planFromAmount(amountCents: number): {
  tier: PlanTier;
  interval: PlanInterval;
} {
  const growthYear = planAmountCents("yearly", "growth");
  const starterYear = planAmountCents("yearly", "starter");
  const growthMonth = planAmountCents("monthly", "growth");
  if (amountCents >= growthYear - 50) return { tier: "growth", interval: "yearly" };
  if (amountCents >= starterYear - 50) return { tier: "starter", interval: "yearly" };
  if (amountCents >= growthMonth - 50) return { tier: "growth", interval: "monthly" };
  return { tier: "starter", interval: "monthly" };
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

export type PlanProfile = {
  plan_status?: string | null;
  plan_expires_at?: string | null;
  plan_tier?: string | null;
};

export function planHasGrowth(profile?: PlanProfile | null) {
  if (!profile) return false;
  if (!planIsLive(profile.plan_expires_at)) return false;
  if ((profile.plan_status ?? "trialing") === "trialing") return true;
  return parsePlanTier(profile.plan_tier) === "growth";
}

/** Visit and rest-due email. Any live trial, Starter, or Growth. */
export function planHasMail(profile?: PlanProfile | null) {
  return Boolean(profile && planIsLive(profile.plan_expires_at));
}

export function heldFeeCopy() {
  const starter = `Starter is $${PRICE.monthly} a month or $${PRICE.yearly} a year`;
  const growth = `Growth is $${PRICE.growthMonthly} a month or $${PRICE.growthYearly} a year`;
  return {
    starter,
    growth,
    paid: `${starter}. ${growth}`,
    full: `Start free for 14 days. Then ${starter}, or ${growth}`,
  };
}
