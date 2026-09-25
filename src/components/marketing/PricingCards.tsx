"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { PRICE } from "@/lib/constants";
import { HELD_PLATFORM_FEE_PERCENT } from "@/lib/plan";
import { fill, type Messages } from "@/lib/i18n";
import { cn, formatMoney } from "@/lib/utils";

export function PricingCards({
  copy,
  freePoints,
  proPoints,
}: {
  copy: Messages["pricing"];
  freePoints: string[];
  proPoints: string[];
}) {
  const [on, setOn] = useState<"free" | "pro">("pro");

  return (
    <div className="mt-8 grid gap-4 sm:mt-10 lg:grid-cols-2 lg:gap-6">
      <PricingCard active={on === "free"} onPick={() => setOn("free")}>
        <p className="text-[10px] uppercase tracking-[0.2em] text-signal">
          {copy.free}
        </p>
        <p className="mt-3 flex items-baseline gap-1.5 font-display leading-none">
          <span className="text-4xl tracking-tight sm:text-5xl">
            {formatMoney(0)}
          </span>
          <span className="text-lg text-dim">/mo</span>
        </p>
        <p className="mt-2 text-sm font-medium text-paper">
          {fill(copy.feeLine, { percent: HELD_PLATFORM_FEE_PERCENT.free })}
        </p>
        <p className="mt-3 text-sm text-dim">{copy.freeHint}</p>
        <ul className="mt-6 flex-1 space-y-3 text-base text-paper">
          {freePoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <CardCta>
          <ButtonLink href="/signup" className="w-full">
            {copy.freeCta}
          </ButtonLink>
        </CardCta>
      </PricingCard>
      <PricingCard
        active={on === "pro"}
        featured
        onPick={() => setOn("pro")}
      >
        <span className="pricing-card-badge">{copy.proBadge}</span>
        <p className="text-[10px] uppercase tracking-[0.2em] text-signal">
          {copy.pro}
        </p>
        <p className="mt-3 flex items-baseline gap-1.5 font-display leading-none">
          <span className="text-4xl tracking-tight sm:text-5xl">
            {formatMoney(PRICE.proMonthly)}
          </span>
          <span className="text-lg text-dim">/mo</span>
        </p>
        <p className="mt-2 text-sm text-dim">
          {fill(copy.orYear, { price: formatMoney(PRICE.proYearly) })}
        </p>
        <p className="mt-2 text-sm font-medium text-paper">
          {fill(copy.feeLine, { percent: HELD_PLATFORM_FEE_PERCENT.pro })}
        </p>
        <p className="mt-3 text-sm text-dim">{copy.proHint}</p>
        <ul className="mt-6 flex-1 space-y-3 text-base text-paper">
          {proPoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <CardCta>
          <ButtonLink href="/signup" className="w-full">
            {copy.start}
          </ButtonLink>
        </CardCta>
      </PricingCard>
    </div>
  );
}

function CardCta({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-8" onClick={(event) => event.stopPropagation()}>
      {children}
    </div>
  );
}

function PricingCard({
  active,
  featured,
  onPick,
  children,
}: {
  active: boolean;
  featured?: boolean;
  onPick: () => void;
  children: React.ReactNode;
}) {
  return (
    <article
      role="button"
      tabIndex={0}
      aria-pressed={active}
      onClick={onPick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onPick();
        }
      }}
      className={cn(
        "pricing-card held-card relative flex cursor-pointer flex-col rounded-[1.75rem] p-5 text-start sm:rounded-[2rem] sm:p-8",
        featured ? "pricing-card-featured" : "",
        active ? "pricing-card-on" : "",
      )}
    >
      {children}
    </article>
  );
}
