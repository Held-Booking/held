import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { SiteChrome } from "@/components/marketing/SiteChrome";
import { Reveal } from "@/components/fx/Reveal";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { HomeFaq } from "@/components/marketing/HomeFaq";
import { DEMO_SLUG } from "@/lib/constants";
import { heldFeeCopy } from "@/lib/plan";
import { absUrl, breadcrumbNode, faqNode, pageMeta } from "@/lib/seo";

const MARKETS =
  "Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire";

export const metadata: Metadata = pageMeta({
  title: "Calendly Alternative in Africa with Deposits | Held",
  description:
    "Looking for a Calendly alternative in Africa? Held adds a booking deposit via Paystack so the date is actually held — not just scheduled. For professionals in Paystack payout markets.",
  path: "/calendly-alternative-africa",
  absoluteTitle: true,
});

const FAQS = [
  {
    q: "Is Held a Calendly alternative for Africa?",
    a: `Yes, if you need more than a free time slot. Calendly is strong for scheduling. Held is a booking page where clients also pay a deposit through Paystack, so a maybe becomes a booking. Available to professionals in ${MARKETS}.`,
  },
  {
    q: "Why use deposits instead of free scheduling?",
    a: "Across Africa, many bookings start in WhatsApp and never show up. A deposit confirms the date. Chat stays the conversation; checkout is the commitment.",
  },
  {
    q: "Does Held replace WhatsApp?",
    a: "No. Share your Held link in WhatsApp. Clients book and pay there. You keep WhatsApp for the work conversation.",
  },
  {
    q: "How is Held priced compared to free tools?",
    a: `Start free for 14 days. Then ${heldFeeCopy().full}. Held does not take a percentage of your bookings. The deposit is yours.`,
  },
];

export default function CalendlyAlternativeAfricaPage() {
  return (
    <SiteChrome>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              "@id": `${absUrl("/calendly-alternative-africa")}#page`,
              url: absUrl("/calendly-alternative-africa"),
              name: "Calendly Alternative in Africa with Deposits | Held",
              description:
                "Held is a Calendly-style booking page for African professionals with Paystack deposits so the date is held.",
              isPartOf: { "@id": `${absUrl()}/#website` },
              about: { "@id": `${absUrl()}/#app` },
            },
            breadcrumbNode([
              { name: "Home", path: "/" },
              {
                name: "Calendly alternative Africa",
                path: "/calendly-alternative-africa",
              },
            ]),
            faqNode(FAQS),
          ],
        }}
      />
      <main className="held-shell held-below-nav mx-auto flex w-full max-w-2xl flex-1 flex-col rounded-[1.75rem] px-5 pb-16 text-center sm:rounded-[2.25rem] sm:px-10 lg:text-start">
        <Reveal>
          <Breadcrumbs
            items={[
              {
                name: "Calendly alternative Africa",
                path: "/calendly-alternative-africa",
              },
            ]}
          />
          <p className="mt-6 text-[10px] uppercase tracking-[0.32em] text-signal">
            alternative
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-6xl">
            Calendly alternative in Africa — with a deposit
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-dim sm:text-lg">
            Scheduling alone is not enough when clients say yes in chat and never
            show. Held is the booking page for African professionals who need
            the date held with a Paystack deposit.
          </p>
        </Reveal>

        <Reveal
          delay={0.05}
          className="mt-10 space-y-8 text-sm leading-relaxed text-dim sm:text-base"
        >
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Calendly schedules. Held books.
            </h2>
            <p className="mt-3">
              Calendly is excellent when a free meeting slot is enough. Many
              photographers, tutors, coaches, and consultants across {MARKETS}{" "}
              need the next step: the client pays a deposit so the time is
              actually held.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              What you get with Held
            </h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-start">
              <li>One public booking page for services and availability</li>
              <li>Deposit at checkout via Paystack to your local bank</li>
              <li>No commission on the job — only Held’s subscription fee</li>
              <li>Share the link in WhatsApp, Instagram, or email</li>
              <li>Optional Google Calendar busy times</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Compare the job to be done
            </h2>
            <p className="mt-3">
              If you only need free intro calls, a calendar tool may be enough.
              If you sell paid sessions and lose hours to no-shows, use{" "}
              <Link href="/booking-software-africa" className="text-signal">
                Held booking software in Africa
              </Link>
              .
            </p>
          </section>
        </Reveal>

        <HomeFaq title="Calendly vs Held in Africa" items={FAQS} />

        <Reveal className="mt-10 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
          <ButtonLink href="/signup" className="w-full sm:w-auto">
            Get your booking page
          </ButtonLink>
          <ButtonLink
            href={`/book/${DEMO_SLUG}`}
            variant="ghost"
            className="w-full sm:w-auto"
          >
            See a live example
          </ButtonLink>
        </Reveal>
      </main>
    </SiteChrome>
  );
}
