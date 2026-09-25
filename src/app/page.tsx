import { FeatureAccordion } from "@/components/marketing/FeatureAccordion";
import { HeroStage } from "@/components/marketing/HeroStage";
import { HomeFaq } from "@/components/marketing/HomeFaq";
import { ProfessionsMarquee } from "@/components/marketing/ProfessionsMarquee";
import { SiteChrome } from "@/components/marketing/SiteChrome";
import { SplitStory } from "@/components/marketing/SplitStory";
import { ToolsStrip } from "@/components/marketing/ToolsStrip";
import { TradeGrid } from "@/components/marketing/TradeGrid";
import { VoiceOfHeld } from "@/components/marketing/VoiceOfHeld";
import { WorkAtmosphere } from "@/components/marketing/WorkAtmosphere";
import { WorksMarquee } from "@/components/marketing/WorksMarquee";
import { JsonLd } from "@/components/seo/JsonLd";
import { DEMO_TIMEZONE } from "@/lib/constants";
import { upcomingOpenDays } from "@/lib/schedule";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { faqNode, pageMeta } from "@/lib/seo";
import { listPublishedReviews, reviewsNode } from "@/lib/reviews";
import type { Metadata } from "next";

export const metadata: Metadata = pageMeta({
  title: "Booking Software for Professionals | Held",
  description:
    "Held is booking software for professionals across Africa where Paystack payouts are available. One page where clients choose a service, pick a time, and pay a deposit via Paystack. Free: $0/month + 5% Held fee. Pro: $12/month + 0% Held fee. Processor fees are separate.",
  path: "/",
  absoluteTitle: true,
});

export default async function Home() {
  const [lang, reviews] = await Promise.all([getLang(), listPublishedReviews()]);
  const t = dict(lang);
  const lockDays = upcomingOpenDays([6, 0], 6, new Date(), DEMO_TIMEZONE).map(
    (day) => day.id,
  );
  const reviewSchema = reviewsNode(reviews);
  const faqs = [
    { q: t.home.faq1q, a: t.home.faq1a },
    { q: t.home.faq2q, a: t.home.faq2a },
    { q: t.home.faq3q, a: t.home.faq3a },
    { q: t.home.faq4q, a: t.home.faq4a },
    { q: t.home.faq5q, a: t.home.faq5a },
  ];
  const steps = [
    { t: t.home.step1, d: t.home.step1d },
    { t: t.home.step2, d: t.home.step2d },
    { t: t.home.step3, d: t.home.step3d },
    { t: t.home.step4, d: t.home.step4d },
  ];

  return (
    <SiteChrome>
      <JsonLd data={faqNode(faqs)} />
      {reviewSchema ? <JsonLd data={reviewSchema} /> : null}
      <main>
        <HeroStage copy={t.home} days={lockDays} />
        <TradeGrid copy={t.home} />
        <WorkAtmosphere copy={t.home} />
        <ProfessionsMarquee />
        <SplitStory copy={t.home} />
        <FeatureAccordion copy={t.home} />
        <ToolsStrip copy={t.home} />
        <VoiceOfHeld
          reviews={reviews}
          kicker={t.home.voiceKicker}
          title={t.home.voiceTitle}
          bookWith={t.home.voiceBook}
        />
        <WorksMarquee copy={t.home} steps={steps} />
        <HomeFaq title={t.home.faqTitle} items={faqs} />
      </main>
    </SiteChrome>
  );
}
