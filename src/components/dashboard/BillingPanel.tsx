"use client";

import { useState, useTransition } from "react";
import { cancelPlan, startPlan } from "@/app/dashboard/actions";
import { PRICE } from "@/lib/constants";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import type { PlanTier } from "@/lib/plan";
import { cn, formatMoney } from "@/lib/utils";

export function BillingPanel({
  live,
  paid,
  status,
  interval,
  tier,
  daysLeft,
  expiresLabel,
}: {
  live: boolean;
  paid: boolean;
  status: string;
  interval: string | null;
  tier: PlanTier;
  daysLeft: number;
  expiresLabel: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const current = paid ? tier : live ? "trial" : "none";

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
        description="Held’s subscription is separate from client deposits. Held never takes a percentage of your bookings. Switching starts a new Paystack plan. Existing packs, series, and portal data stay."
      />

      {error ? (
        <p className="mt-6 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}

      {paid ? (
        <p className="mt-6 text-sm">
          {`You are on ${tier === "growth" ? "Growth" : "Starter"} ${interval === "yearly" ? "yearly" : "monthly"}. Paid through ${expiresLabel}.`}
        </p>
      ) : (
        <p
          className={cn(
            "mt-6 rounded-2xl border px-4 py-3 text-sm leading-relaxed",
            live && daysLeft <= 7
              ? "dash-trial-alert dash-trial-copy"
              : "border-line",
          )}
        >
          {live
            ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left on Start free. Every Growth feature is on until then.`
            : "Start free ended. Pay Starter or Growth to keep taking deposits. Your dashboard stays open. The public link is paused."}
        </p>
      )}

      <div className="mt-6 grid gap-3 lg:grid-cols-3">
        <PlanCard
          name="Start free"
          price="Free"
          year="14 days. Every Growth feature. No card."
          hidePerMonth
          points={[
            "Every Growth feature for 14 days",
            "No card",
            "Then Starter or Growth",
          ]}
          current={current === "trial"}
        >
          {current === "trial" ? (
            <p className="mt-4 text-sm text-signal">
              This is your trial. {daysLeft} day{daysLeft === 1 ? "" : "s"} left.
            </p>
          ) : current === "none" ? (
            <p className="mt-4 text-sm text-dim">
              The trial ended. Choose Starter or Growth to keep taking deposits.
            </p>
          ) : (
            <p className="mt-4 text-sm text-dim">Trial already used.</p>
          )}
        </PlanCard>
        <PlanCard
          name="Starter"
          price={formatMoney(PRICE.monthly)}
          year={formatMoney(PRICE.yearly)}
          points={[
            "Unlimited bookings",
            "Accept payments",
            "Branded booking page",
            "Email confirmations",
            "Email reminders",
          ]}
          current={current === "starter"}
        >
          {current === "starter" ? (
            <p className="mt-4 text-sm text-signal">This is your plan.</p>
          ) : (
            <PayButtons
              tier="starter"
              pending={pending}
              pay={pay}
              monthlyLabel={`${formatMoney(PRICE.monthly)} a month`}
              yearlyLabel={`${formatMoney(PRICE.yearly)} a year`}
            />
          )}
        </PlanCard>
        <PlanCard
          name="Growth"
          price={formatMoney(PRICE.growthMonthly)}
          year={formatMoney(PRICE.growthYearly)}
          points={[
            "Everything in Starter",
            "WhatsApp and email reminders",
            "Repeating visits",
            "Google Calendar busy times",
            "No Held mark on your page",
            "Visit, rest-due, and book-again notices",
            "Zoom and Meet join links",
            "Client portal, packs, and the board",
            "First reply the same working day",
          ]}
          current={current === "growth"}
          featured
        >
          {current === "growth" ? (
            <p className="mt-4 text-sm text-signal">This is your plan.</p>
          ) : (
            <PayButtons
              tier="growth"
              pending={pending}
              pay={pay}
              monthlyLabel={`${formatMoney(PRICE.growthMonthly)} a month`}
              yearlyLabel={`${formatMoney(PRICE.growthYearly)} a year`}
            />
          )}
        </PlanCard>
      </div>

      {paid && status !== "canceled" ? (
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
            {pending ? "Canceling..." : "Cancel at period end"}
          </button>
        </form>
      ) : null}
      {paid && status === "canceled" ? (
        <p className="mt-6 text-sm text-dim">
          Canceled. Deposits stay on until {expiresLabel}.
        </p>
      ) : null}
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
        {featured ? " · more" : ""}
      </p>
      <p className="mt-2 font-display text-3xl">
        {price}
        {hidePerMonth ? null : <span className="text-lg text-dim">/mo</span>}
      </p>
      <p className="mt-1 text-sm text-dim">
        {hidePerMonth ? year : `Or ${year} a year.`}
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
  tier,
  pending,
  pay,
  monthlyLabel,
  yearlyLabel,
}: {
  tier: PlanTier;
  pending: boolean;
  pay: (formData: FormData) => void;
  monthlyLabel: string;
  yearlyLabel: string;
}) {
  return (
    <div className="mt-4 flex flex-col gap-2">
      <form action={pay}>
        <input type="hidden" name="tier" value={tier} />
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
        <input type="hidden" name="tier" value={tier} />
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
