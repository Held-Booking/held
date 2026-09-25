"use client";

import { useState, useTransition } from "react";
import { cancelPlan, startPlan } from "@/app/dashboard/actions";
import { PRICE } from "@/lib/constants";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import { HELD_PLATFORM_FEE_PERCENT, type PlanTier } from "@/lib/plan";
import { cn, formatMoney } from "@/lib/utils";

export function BillingPanel({
  live,
  paid,
  status,
  interval,
  tier,
  daysLeft,
  expiresLabel,
  freeFeesThisMonthCents = null,
  feeCurrency = null,
}: {
  live: boolean;
  paid: boolean;
  status: string;
  interval: string | null;
  tier: PlanTier;
  daysLeft: number;
  expiresLabel: string;
  /** Sum of snapped Held fees this calendar month (minor units), when known. */
  freeFeesThisMonthCents?: number | null;
  feeCurrency?: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const onPro = paid && tier === "pro";
  const onFree = !onPro;
  const showFeeTotal =
    onFree &&
    freeFeesThisMonthCents != null &&
    freeFeesThisMonthCents > 0;
  const showFeeCompare =
    showFeeTotal &&
    (feeCurrency ?? "USD").toUpperCase() === "USD" &&
    freeFeesThisMonthCents! > PRICE.proMonthly * 100;

  function pay(formData: FormData) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await startPlan(formData);
        if (result?.error) setError(result.error);
      } catch {
        // Paystack redirect
      }
    });
  }

  return (
    <div>
      <DashPageHeader
        title="Billing"
        description={`Free is $0 with a ${HELD_PLATFORM_FEE_PERCENT.free}% Held fee on successful payments. Pro is ${formatMoney(PRICE.proMonthly)}/month with a ${HELD_PLATFORM_FEE_PERCENT.pro}% Held fee. Payment processor fees are separate.`}
      />

      {error ? (
        <p className="mt-6 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}

      {onFree ? (
        <p className="mt-6 rounded-2xl border border-line px-4 py-3 text-sm leading-relaxed">
          {`You're on Free. ${HELD_PLATFORM_FEE_PERCENT.free}% Held fee applies to successful payments processed through Held. Upgrade to Pro for ${formatMoney(PRICE.proMonthly)}/month and ${HELD_PLATFORM_FEE_PERCENT.pro}% Held fee.`}
          {showFeeTotal ? (
            <>
              {" "}
              This month you've paid about{" "}
              {formatMoney(freeFeesThisMonthCents! / 100, feeCurrency ?? undefined)}{" "}
              in Held fees on Free.
              {showFeeCompare
                ? ` Pro would cost ${formatMoney(PRICE.proMonthly)}/month.`
                : ""}
            </>
          ) : null}
        </p>
      ) : (
        <p className="mt-6 text-sm">
          {`You're on Pro ${interval === "yearly" ? "yearly" : "monthly"}. ${HELD_PLATFORM_FEE_PERCENT.pro}% Held fee. Paid through ${expiresLabel}.`}
        </p>
      )}

      <div className="mt-6 grid gap-3 lg:grid-cols-2">
        <PlanCard
          name="Free"
          price={formatMoney(0)}
          year={`${HELD_PLATFORM_FEE_PERCENT.free}% Held fee on successful payments`}
          hidePerMonth={false}
          points={[
            "$0 / month",
            `${HELD_PLATFORM_FEE_PERCENT.free}% Held platform fee on successful payments`,
            "Booking page with packages and availability",
            "Online bookings and deposits",
            "Email confirmations",
            "Payment processor fees are separate",
          ]}
          current={onFree}
        >
          {onFree ? (
            <p className="mt-4 text-sm text-signal">This is your plan.</p>
          ) : (
            <p className="mt-4 text-sm text-dim">
              After Pro ends, you return to Free with a {HELD_PLATFORM_FEE_PERCENT.free}% Held fee on new payments.
            </p>
          )}
        </PlanCard>
        <PlanCard
          name="Pro"
          price={formatMoney(PRICE.proMonthly)}
          year={formatMoney(PRICE.proYearly)}
          points={[
            `${formatMoney(PRICE.proMonthly)} / month`,
            `${HELD_PLATFORM_FEE_PERCENT.pro}% Held platform fee`,
            "Everything on Free",
            "WhatsApp and email reminders",
            "Repeating visits",
            "Google Calendar busy times",
            "No Held mark on your page",
            "Zoom and Meet join links",
            "Client portal, packs, and the board",
            "Payment processor fees are separate",
          ]}
          current={onPro}
          featured
        >
          {onPro ? (
            <p className="mt-4 text-sm text-signal">This is your plan.</p>
          ) : (
            <PayButtons
              pending={pending}
              pay={pay}
              monthlyLabel={`${formatMoney(PRICE.proMonthly)} a month`}
              yearlyLabel={`${formatMoney(PRICE.proYearly)} a year`}
            />
          )}
        </PlanCard>
      </div>

      {onPro && status !== "canceled" ? (
        <form
          className="mt-6"
          action={() => {
            setError(null);
            startTransition(async () => {
              const result = await cancelPlan();
              if (result?.error) setError(result.error);
            });
          }}
        >
          <button
            type="submit"
            disabled={pending}
            className="min-h-12 w-full rounded-full border border-line text-sm disabled:opacity-40"
          >
            {pending ? "Canceling..." : "Cancel Pro at period end"}
          </button>
        </form>
      ) : null}
      {onPro && status === "canceled" ? (
        <p className="mt-6 text-sm text-dim">
          Canceled. {HELD_PLATFORM_FEE_PERCENT.pro}% Held fee stays until {expiresLabel}. Then Free ({HELD_PLATFORM_FEE_PERCENT.free}% Held fee) applies to new payments.
        </p>
      ) : null}
      {live && daysLeft > 0 && daysLeft < 400 && onPro ? null : null}
    </div>
  );
}

function PlanCard({
  name,
  price,
  year,
  points,
  current,
  featured,
  hidePerMonth,
  children,
}: {
  name: string;
  price: string;
  year: string;
  points: string[];
  current?: boolean;
  featured?: boolean;
  hidePerMonth?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border bg-void-2 px-4 py-5 text-start",
        current ? "border-paper" : "border-line",
      )}
    >
      <p className="text-[10px] uppercase tracking-[0.16em] text-signal">
        {name}
        {featured ? " · recommended" : ""}
      </p>
      <p className="mt-2 font-display text-3xl">
        {price}
        {hidePerMonth ? null : <span className="text-lg text-dim">/mo</span>}
      </p>
      <p className="mt-1 text-sm text-dim">
        {hidePerMonth ? year : name === "Free" ? year : `Or ${year} a year.`}
      </p>
      <ul className="mt-4 space-y-1.5 text-sm text-dim">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      {children}
    </div>
  );
}

function PayButtons({
  pending,
  pay,
  monthlyLabel,
  yearlyLabel,
}: {
  pending: boolean;
  pay: (formData: FormData) => void;
  monthlyLabel: string;
  yearlyLabel: string;
}) {
  return (
    <div className="mt-4 flex flex-col gap-2">
      <form action={pay}>
        <input type="hidden" name="tier" value="pro" />
        <input type="hidden" name="interval" value="monthly" />
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Opening Paystack..." : monthlyLabel}
        </button>
      </form>
      <form action={pay}>
        <input type="hidden" name="tier" value="pro" />
        <input type="hidden" name="interval" value="yearly" />
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 w-full rounded-full border border-line text-sm disabled:opacity-40"
        >
          {pending ? "Opening Paystack..." : yearlyLabel}
        </button>
      </form>
    </div>
  );
}
