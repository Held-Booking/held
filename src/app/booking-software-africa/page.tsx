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
  title: "Booking Software for Professionals in Africa | Held",
  description:
    "Held is booking software for professionals across Africa where Paystack payouts are available. Clients pick a service and time, pay a deposit via Paystack, and the date is held. No percentage of your job.",
  path: "/booking-software-africa",
  absoluteTitle: true,
});

const FAQS = [
  {
    q: "Where is Held available in Africa?",
    a: `Held is for professionals in ${MARKETS} — countries where Paystack can pay out to your bank. Clients can book from anywhere.`,
  },
  {
    q: "Does Held work with Paystack?",
    a: "Yes. Client deposits run on Paystack and pay out to your local bank in supported African markets. Held is not a bank and does not hold the deposit as escrow.",
  },
  {
    q: "Can clients book from WhatsApp?",
    a: "Yes. Share your Held link in WhatsApp, Instagram, or email. Chat stays the conversation. Checkout on Held is the commitment.",
  },
  {
    q: "How much does Held cost?",
    a: `Start free for 14 days. Then ${heldFeeCopy().full}, billed in USD. The deposit from your client is yours.`,
  },
  {
    q: "Who uses Held?",
    a: "Photographers, tutors, coaches, consultants, designers, developers, beauty professionals, and anyone else who sells an hour across our African markets. Clients can book from anywhere.",
  },
];

export default function BookingSoftwareAfricaPage() {
  return (
    <SiteChrome>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              "@id": `${absUrl("/booking-software-africa")}#page`,
              url: absUrl("/booking-software-africa"),
              name: "Booking Software for Professionals in Africa | Held",
              description:
                "Booking software for African professionals in Paystack payout markets. One page for services, availability, and a deposit.",
              isPartOf: { "@id": `${absUrl()}/#website` },
              about: { "@id": `${absUrl()}/#app` },
            },
            breadcrumbNode([
              { name: "Home", path: "/" },
              {
                name: "Booking software in Africa",
                path: "/booking-software-africa",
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
                name: "Booking software in Africa",
                path: "/booking-software-africa",
              },
            ]}
          />
          <p className="mt-6 text-[10px] uppercase tracking-[0.32em] text-signal">
            africa
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-6xl">
            Booking software for professionals in Africa
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-dim sm:text-lg">
            Held gives you one link where clients choose a service, pick a time,
            and pay a deposit through Paystack so the date is actually booked —
            not stuck in WhatsApp maybes. Built for pros in {MARKETS}.
          </p>
        </Reveal>

        <Reveal
          delay={0.05}
          className="mt-10 space-y-8 text-sm leading-relaxed text-dim sm:text-base"
        >
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Built for how African professionals get booked
            </h2>
            <p className="mt-3">
              Most bookings still start in chat. “Are you free Saturday?” turns
              into a maybe, then a no-show. Held turns that into a booking page:
              services, prices, availability, and a deposit on one public link
              you can send from WhatsApp or Instagram.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Paystack deposits to your bank
            </h2>
            <p className="mt-3">
              Clients pay the deposit through Paystack. The money goes to you in
              markets where Paystack offers payouts. Held never takes a
              percentage of the job. {heldFeeCopy().full}, billed in USD,
              separate from the deposit.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Who it is for
            </h2>
            <p className="mt-3">
              Photographers, tutors, coaches, consultants, designers,
              developers, beauty professionals, and other appointment-based
              businesses across {MARKETS}. If you sell an hour, Held can hold
              it.
            </p>
            <p className="mt-3">
              Also see{" "}
              <Link
                href="/photographer-booking-africa"
                className="text-signal"
              >
                photographer booking in Africa
              </Link>{" "}
              and{" "}
              <Link
                href="/calendly-alternative-africa"
                className="text-signal"
              >
                Calendly alternative with deposits
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              How it works
            </h2>
            <ol className="mt-4 space-y-3 text-start">
              <li>
                <span className="font-medium text-paper">1.</span> Create your
                Held page and list packages with deposit amounts.
              </li>
              <li>
                <span className="font-medium text-paper">2.</span> Share the link
                in WhatsApp, Instagram, email, or your bio.
              </li>
              <li>
                <span className="font-medium text-paper">3.</span> The client
                chooses the service and time, then pays.
              </li>
              <li>
                <span className="font-medium text-paper">4.</span> The booking
                lands in your schedule. You get on with the work.
              </li>
            </ol>
            <p className="mt-3">
              Full walkthrough on{" "}
              <Link href="/how-it-works" className="text-signal">
                How it works
              </Link>
              . Plans on{" "}
              <Link href="/pricing" className="text-signal">
                Pricing
              </Link>
              .
            </p>
          </section>
        </Reveal>

        <HomeFaq title="Questions about Held in Africa" items={FAQS} />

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
