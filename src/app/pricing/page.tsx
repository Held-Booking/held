import type { Metadata } from "next";
import { SiteChrome } from "@/components/marketing/SiteChrome";
import { Reveal } from "@/components/fx/Reveal";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { HomeFaq } from "@/components/marketing/HomeFaq";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { DEMO_SLUG, PRICE } from "@/lib/constants";
import { dict, fill } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { faqNode, pageMeta } from "@/lib/seo";
import { formatMoney } from "@/lib/utils";

export const metadata: Metadata = pageMeta({
  title: "Booking software pricing",
  description:
    "Starter is $12 a month or $99 a year. Growth is $29 a month or $239 a year. Booking software with a deposit. No marketplace. No commission. Deposits go to your bank in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire.",
  path: "/pricing",
});

export default async function PricingPage() {
  const t = dict(await getLang());
  const faqs = [
    { q: t.home.faq2q, a: t.home.faq2a },
    { q: t.home.faq3q, a: t.home.faq3a },
    { q: t.home.faq4q, a: t.home.faq4a },
    { q: "What do I pay Held?", a: t.pricing.fees },
  ];
  return (
    <SiteChrome>
      <JsonLd data={faqNode(faqs)} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-8 held-below-nav text-center sm:px-6 lg:text-start">
        <Reveal>
          <Breadcrumbs items={[{ name: "Pricing", path: "/pricing" }]} />
          <h1 className="mt-6 font-display text-4xl tracking-tight sm:text-5xl lg:text-6xl">
            {t.pricing.keep}
          </h1>
          <p className="mt-4 text-base text-dim sm:mt-5 sm:text-lg">
            {t.pricing.trial}
          </p>
          <p className="mt-2 text-sm text-dim sm:text-base">
            {t.pricing.trialAfter}
          </p>
        </Reveal>

        <div className="mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2">
          <Reveal className="held-card rounded-[1.75rem] p-5 text-start sm:rounded-[2rem] sm:p-8">
            <p className="text-[10px] uppercase tracking-[0.2em] text-signal">
              {t.pricing.starter}
            </p>
            <p className="mt-3 flex items-baseline gap-1.5 font-display leading-none">
              <span className="text-4xl tracking-tight sm:text-5xl">
                {formatMoney(PRICE.monthly)}
              </span>
              <span className="text-lg text-dim">/mo</span>
            </p>
            <p className="mt-2 text-sm text-dim">
              {fill(t.pricing.orYear, { price: formatMoney(PRICE.yearly) })}
            </p>
            <p className="mt-3 text-sm text-dim">{t.pricing.starterHint}</p>
            <ul className="mt-6 space-y-3 text-base text-paper">
              <li>{t.pricing.page}</li>
              <li>{t.pricing.deposits}</li>
              <li>{t.pricing.noMarket}</li>
            </ul>
          </Reveal>
          <Reveal
            delay={0.06}
            className="held-card rounded-[1.75rem] p-5 text-start sm:rounded-[2rem] sm:p-8"
          >
            <p className="text-[10px] uppercase tracking-[0.2em] text-signal">
              {t.pricing.growth}
            </p>
            <p className="mt-3 flex items-baseline gap-1.5 font-display leading-none">
              <span className="text-4xl tracking-tight sm:text-5xl">
                {formatMoney(PRICE.growthMonthly)}
              </span>
              <span className="text-lg text-dim">/mo</span>
            </p>
            <p className="mt-2 text-sm text-dim">
              {fill(t.pricing.orYear, { price: formatMoney(PRICE.growthYearly) })}
            </p>
            <p className="mt-3 text-sm text-dim">{t.pricing.growthHint}</p>
            <p className="mt-4 text-sm font-medium text-paper">{t.pricing.growthPlus}</p>
            <ul className="mt-3 space-y-3 text-base text-paper">
              <li>{t.pricing.growthPortal}</li>
              <li>{t.pricing.growthRepeat}</li>
              <li>{t.pricing.growthBoard}</li>
              <li>{t.pricing.growthAuto}</li>
              <li>{t.pricing.growthMark}</li>
            </ul>
          </Reveal>
        </div>

        <Reveal delay={0.1} className="mt-8 text-start sm:mt-10">
          <p className="text-sm leading-relaxed text-dim">{t.pricing.fees}</p>
          <p className="mt-2 text-sm leading-relaxed text-dim">{t.pricing.where}</p>
          <div className="mt-6 flex flex-col items-center gap-3 lg:flex-row lg:items-center">
            <ButtonLink href="/signup" className="w-full sm:w-auto">
              {t.pricing.start}
            </ButtonLink>
            <ButtonLink
              href={`/book/${DEMO_SLUG}`}
              variant="ghost"
              className="w-full sm:w-auto"
            >
              {t.pricing.seeBooking}
            </ButtonLink>
          </div>
        </Reveal>
        <HomeFaq title={t.home.faqTitle} items={faqs} />
      </main>
    </SiteChrome>
  );
}
