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
  title: "Photographer Booking Page in Africa | Held",
  description:
    "Photographers across Africa: publish one booking page. Clients pick a package and time, pay a deposit via Paystack, and the shoot date is held. Free: $0/month + 5% Held fee. Pro: $12/month + 0% Held fee. Processor fees are separate.",
  path: "/photographer-booking-africa",
  absoluteTitle: true,
});

const FAQS = [
  {
    q: "How do photographers in Africa take bookings online?",
    a: `With Held, you publish packages and availability on one link. Clients choose a shoot type and time, pay a deposit through Paystack, and the date is held. Available in ${MARKETS}.`,
  },
  {
    q: "Can I take a booking deposit for photoshoots?",
    a: `Yes. Set the deposit on each package. The client pays at checkout. The money goes to your bank via Paystack. ${heldFeeCopy().full} Processor fees are separate.`,
  },
  {
    q: "Can I send the link on Instagram or WhatsApp?",
    a: "Yes. Put your Held link in your bio or chat. Clients book without a long back-and-forth about dates.",
  },
  {
    q: "What does Held cost for photographers?",
    a: `${heldFeeCopy().full} The client deposit is yours.`,
  },
];

export default function PhotographerBookingAfricaPage() {
  return (
    <SiteChrome>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              "@id": `${absUrl("/photographer-booking-africa")}#page`,
              url: absUrl("/photographer-booking-africa"),
              name: "Photographer Booking Page in Africa | Held",
              description:
                "Booking page for African photographers with Paystack deposits. Free: $0/month + 5% Held fee. Pro: $12/month + 0% Held fee.",
              isPartOf: { "@id": `${absUrl()}/#website` },
              about: { "@id": `${absUrl()}/#app` },
            },
            breadcrumbNode([
              { name: "Home", path: "/" },
              {
                name: "Photographer booking Africa",
                path: "/photographer-booking-africa",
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
                name: "Photographer booking Africa",
                path: "/photographer-booking-africa",
              },
            ]}
          />
          <p className="mt-6 text-[10px] uppercase tracking-[0.32em] text-signal">
            photographers
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-6xl">
            Photographer booking page in Africa
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-dim sm:text-lg">
            Stop protecting shoot dates for “I’ll confirm.” Held gives
            photographers across {MARKETS} one link for packages, times, and a
            Paystack deposit.
          </p>
        </Reveal>

        <Reveal
          delay={0.05}
          className="mt-10 space-y-8 text-sm leading-relaxed text-dim sm:text-base"
        >
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              From Instagram DM to a held date
            </h2>
            <p className="mt-3">
              Clients find you on Instagram or WhatsApp. Send your Held link.
              They pick portrait, wedding, or event package, choose a slot, and
              pay the deposit. You show up to a real booking.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Packages with deposits
            </h2>
            <p className="mt-3">
              List your shoot types with prices and deposit amounts.{" "}
              {heldFeeCopy().full} Processor fees are separate.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Part of Held for African professionals
            </h2>
            <p className="mt-3">
              Photographers are one of the trades Held serves. See all{" "}
              <Link href="/booking-software-africa" className="text-signal">
                booking software for professionals in Africa
              </Link>{" "}
              and{" "}
              <Link href="/how-it-works" className="text-signal">
                how Held works
              </Link>
              .
            </p>
          </section>
        </Reveal>

        <HomeFaq title="Photographer booking FAQs" items={FAQS} />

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
