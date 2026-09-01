"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { PRICE } from "@/lib/constants";
import { fill, type Messages } from "@/lib/i18n";
import { cn, formatMoney } from "@/lib/utils";

export function PricingCards({
  copy,
  starterPoints,
}: {
  copy: Messages["pricing"];
  starterPoints: string[];
}) {
  const [on, setOn] = useState<"free" | "starter" | "growth">("growth");

  return (
    <div className="mt-8 grid gap-4 sm:mt-10 lg:grid-cols-3">
      <PricingCard
        active={on === "free"}
        onPick={() => setOn("free")}
      >
        <p className="text-[10px] uppercase tracking-[0.2em] text-signal">
          {copy.free}
        </p>
        <p className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">
          {copy.freePrice}
        </p>
        <p className="mt-2 text-sm text-dim">{copy.freeHint}</p>
        <p className="mt-3 text-sm text-dim">{copy.freeAfter}</p>
        <ul className="mt-6 flex-1 space-y-3 text-base text-paper">
          <li>{copy.freeAll}</li>
          <li>{copy.freeCard}</li>
          <li>{copy.freeKeep}</li>
        </ul>
        <CardCta>
          <ButtonLink href="/signup" className="w-full">
            {copy.freeCta}
          </ButtonLink>
        </CardCta>
      </PricingCard>
      <PricingCard
        active={on === "starter"}
        onPick={() => setOn("starter")}
      >
        <p className="text-[10px] uppercase tracking-[0.2em] text-signal">
          {copy.starter}
        </p>
        <p className="mt-3 flex items-baseline gap-1.5 font-display leading-none">
          <span className="text-4xl tracking-tight sm:text-5xl">
            {formatMoney(PRICE.monthly)}
          </span>
          <span className="text-lg text-dim">/mo</span>
        </p>
        <p className="mt-2 text-sm text-dim">
          {fill(copy.orYear, { price: formatMoney(PRICE.yearly) })}
        </p>
        <p className="mt-3 text-sm text-dim">{copy.starterHint}</p>
        <ul className="mt-6 flex-1 space-y-3 text-base text-paper">
          {starterPoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <CardCta>
          <ButtonLink href="/signup" variant="ghost" className="w-full">
            {copy.start}
          </ButtonLink>
        </CardCta>
      </PricingCard>
      <PricingCard
        active={on === "growth"}
        featured
        onPick={() => setOn("growth")}
      >
        <span className="pricing-card-badge">Most popular</span>
        <p className="text-[10px] uppercase tracking-[0.2em] text-signal">
          {copy.growth}
        </p>
        <p className="mt-3 flex items-baseline gap-1.5 font-display leading-none">
          <span className="text-4xl tracking-tight sm:text-5xl">
            {formatMoney(PRICE.growthMonthly)}
          </span>
          <span className="text-lg text-dim">/mo</span>
        </p>
        <p className="mt-2 text-sm text-dim">
          {fill(copy.orYear, { price: formatMoney(PRICE.growthYearly) })}
        </p>
        <p className="mt-3 text-sm text-dim">{copy.growthHint}</p>
        <p className="mt-4 text-sm font-medium text-paper">{copy.growthPlus}</p>
        <ul className="mt-3 flex-1 space-y-3 text-base text-paper">
          <li>{copy.featWa}</li>
          <li>{copy.featRepeat}</li>
          <li>{copy.featBusy}</li>
          <li>{copy.growthMark}</li>
          <li>{copy.featNotices}</li>
          <li>{copy.featMeet}</li>
          <li>{copy.featPortal}</li>
          <li>{copy.featSupport}</li>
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
