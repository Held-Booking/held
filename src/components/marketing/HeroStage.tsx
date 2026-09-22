"use client";

import Link from "next/link";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { EnvelopeGlyph } from "@/components/brand/ProductIcons";
import { GoogleSignup } from "@/components/marketing/GoogleSignup";
import { HeroDemo } from "@/components/marketing/HeroDemo";
import { DEMO_SLUG } from "@/lib/constants";
import type { Messages } from "@/lib/i18n";

export function HeroStage({
  copy,
  days,
}: {
  copy: Messages["home"];
  days?: string[];
}) {
  return (
    <section className="relative z-10 px-3 pt-[var(--held-nav-space)] sm:px-4 lg:px-6">
      <div className="held-shell mx-auto w-full max-w-6xl overflow-hidden rounded-[1.5rem] px-4 pb-5 pt-10 sm:rounded-[1.75rem] sm:px-8 sm:pb-6 sm:pt-12 lg:px-10 lg:pb-8 lg:pt-14">
        <div className="text-center">
          <BrandWordmark priority className="mx-auto text-4xl sm:text-5xl" />
          <p className="mt-4 text-xs font-medium tracking-tight text-signal sm:text-[13px]">
            {copy.eyebrow}
          </p>
          <h1 className="mx-auto mt-3 max-w-[24ch] text-[clamp(2.2rem,6.8vw,3.65rem)] font-medium leading-[1.08] tracking-[-0.045em] text-paper">
            {copy.hold}{" "}
            <span className="text-signal">{copy.theDate}</span>
          </h1>
          <p className="mx-auto mt-4 max-w-lg text-base leading-snug text-dim sm:text-lg">
            {copy.sub}
          </p>
          <div className="mx-auto mt-6 flex w-full max-w-sm flex-col gap-2.5 sm:mt-8 sm:max-w-xl sm:flex-row sm:items-center sm:justify-center sm:gap-3">
            <GoogleSignup
              label={copy.google}
              after="/onboarding"
              className="h-12 min-h-12 w-full whitespace-nowrap sm:h-[3.25rem] sm:min-h-[3.25rem] sm:w-auto sm:min-w-[13.5rem]"
            />
            <Link
              href="/signup"
              className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[16px] border border-line bg-void-2 px-4 text-sm font-medium text-paper hover:border-paper/25 sm:h-[3.25rem] sm:w-auto sm:min-w-[13.5rem] sm:rounded-[18px] sm:px-5"
            >
              <EnvelopeGlyph size={17} />
              {copy.email}
            </Link>
          </div>
          <p className="mt-3">
            <Link
              href={`/book/${DEMO_SLUG}`}
              className="text-sm font-medium text-signal hover:text-paper"
            >
              {copy.seeLive}
            </Link>
          </p>
          <p className="mt-2 text-xs text-dim">{copy.noCard}</p>
        </div>

        <div className="mt-12 sm:mt-16 lg:mt-20">
          <HeroDemo copy={copy} days={days ?? []} />
        </div>
      </div>
    </section>
  );
}
