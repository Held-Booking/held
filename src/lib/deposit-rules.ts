import { depositCents } from "@/lib/money";

export type DepositRuleInput = {
  priceCents: number;
  depositPercent: number;
  depositShortLeadPercent?: number | null;
  shortLeadDays?: number | null;
  depositReturningPercent?: number | null;
  depositPeakPercent?: number | null;
  /** Hours until the visit starts (studio timezone already applied by caller). */
  hoursUntilStart: number;
  /** True when this email has a prior confirmed/completed booking with the vendor. */
  isReturning: boolean;
  /** True for weekend or peak-hour slots when the package defines a peak override. */
  isPeak: boolean;
};

export type DepositRuleResult = {
  percent: number;
  cents: number;
  reason: "base" | "short_lead" | "returning" | "peak";
};

function clampPercent(value: number | null | undefined, fallback: number) {
  if (value == null || !Number.isFinite(value)) return fallback;
  return Math.min(100, Math.max(1, Math.round(value)));
}

/** Resolve the deposit percent using package overrides. Higher commitment wins over softer ones. */
export function resolveDeposit(input: DepositRuleInput): DepositRuleResult {
  const base = clampPercent(input.depositPercent, 30);
  let percent = base;
  let reason: DepositRuleResult["reason"] = "base";

  const shortDays = input.shortLeadDays ?? 2;
  const shortLead =
    input.depositShortLeadPercent != null &&
    input.hoursUntilStart >= 0 &&
    input.hoursUntilStart < shortDays * 24;
  if (shortLead) {
    percent = clampPercent(input.depositShortLeadPercent, percent);
    reason = "short_lead";
  }

  if (input.isPeak && input.depositPeakPercent != null) {
    const peak = clampPercent(input.depositPeakPercent, percent);
    if (peak >= percent) {
      percent = peak;
      reason = "peak";
    }
  }

  if (
    input.isReturning &&
    input.depositReturningPercent != null &&
    reason === "base"
  ) {
    percent = clampPercent(input.depositReturningPercent, percent);
    reason = "returning";
  }

  const priceMajor = input.priceCents / 100;
  return {
    percent,
    cents: depositCents(priceMajor, percent),
    reason,
  };
}

/** Weekend (Sat/Sun) counts as peak for deposit overrides. */
export function isPeakSlot(startsAt: Date, timezone: string) {
  try {
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
    }).format(startsAt);
    return weekday === "Sat" || weekday === "Sun";
  } catch {
    const day = startsAt.getUTCDay();
    return day === 0 || day === 6;
  }
}
