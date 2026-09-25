import type { Metadata } from "next";
import { Reveal } from "@/components/fx/Reveal";
import { PricingCards } from "@/components/marketing/PricingCards";
import { SiteChrome } from "@/components/marketing/SiteChrome";
import { HomeFaq } from "@/components/marketing/HomeFaq";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DEMO_SLUG } from "@/lib/constants";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { heldFeeCopy } from "@/lib/plan";
import { faqNode, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Booking software pricing",
  description: `${heldFeeCopy().full} Booking software with a deposit. No marketplace. Deposits go to your bank in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire.`,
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
  const freePoints = [
    t.pricing.featFeeFree,
    t.pricing.featUnlimited,
    t.pricing.featPay,
    t.pricing.featPage,
    t.pricing.featConfirm,
    t.pricing.featRemind,
    t.pricing.featProcessor,
    t.pricing.noMarket,
  ];
  const proPoints = [
    t.pricing.featFeePro,
    t.pricing.featUnlimited,
    t.pricing.featPay,
    t.pricing.featPage,
    t.pricing.featWa,
    t.pricing.featRepeat,
    t.pricing.featBusy,
    t.pricing.growthMark,
    t.pricing.featNotices,
    t.pricing.featMeet,
    t.pricing.featPortal,
    t.pricing.featProcessor,
  ];
  return (
    <SiteChrome>
      <JsonLd data={faqNode(faqs)} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-8 held-below-nav text-center sm:px-6 lg:text-start">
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

        <PricingCards
          copy={t.pricing}
          freePoints={freePoints}
          proPoints={proPoints}
        />

        <Reveal delay={0.1} className="mt-8 text-start sm:mt-10">
          <p className="text-sm leading-relaxed text-dim">{t.pricing.fees}</p>
          <p className="mt-2 text-sm leading-relaxed text-dim">{t.pricing.where}</p>
          <div className="mt-6 flex flex-col items-center gap-3 lg:flex-row lg:items-center">
            <ButtonLink href="/signup" className="w-full sm:w-auto">
              {t.pricing.freeCta}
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
