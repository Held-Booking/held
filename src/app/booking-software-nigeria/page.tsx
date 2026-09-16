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

export const metadata: Metadata = pageMeta({
  title: "Booking Software for Professionals in Nigeria | Held",
  description:
    "Held is booking software for professionals in Nigeria. Clients pick a service and time, pay a deposit via Paystack, and the date is held. No percentage of your job. Start free for 14 days.",
  path: "/booking-software-nigeria",
  absoluteTitle: true,
});

const FAQS = [
  {
    q: "What is the best booking software for professionals in Nigeria?",
    a: "Held is built for Nigerian professionals who sell their time. Clients book on your page, pay a deposit through Paystack to your bank, and the date is held. Held does not take a cut of the job.",
  },
  {
    q: "Does Held work with Paystack in Nigeria?",
    a: "Yes. Client deposits run on Paystack and pay out to Nigerian banks. Held is not a bank and does not hold the deposit as escrow.",
  },
  {
    q: "Can clients book from WhatsApp?",
    a: "Yes. Share your Held link in WhatsApp, Instagram, or email. Chat stays the conversation. Checkout on Held is the commitment.",
  },
  {
    q: "How much does Held cost in Nigeria?",
    a: `Start free for 14 days. Then ${heldFeeCopy().full}, billed in USD. The deposit from your client is yours.`,
  },
  {
    q: "Who uses Held in Nigeria?",
    a: "Photographers, tutors, coaches, consultants, designers, developers, beauty professionals, and anyone else who sells an hour. Clients can book from anywhere.",
  },
];

export default function BookingSoftwareNigeriaPage() {
  return (
    <SiteChrome>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              "@id": `${absUrl("/booking-software-nigeria")}#page`,
              url: absUrl("/booking-software-nigeria"),
              name: "Booking Software for Professionals in Nigeria | Held",
              description:
                "Booking software for Nigerian professionals. One page for services, availability, and a Paystack deposit.",
              isPartOf: { "@id": `${absUrl()}/#website` },
              about: { "@id": `${absUrl()}/#app` },
            },
            breadcrumbNode([
              { name: "Home", path: "/" },
              {
                name: "Booking software in Nigeria",
                path: "/booking-software-nigeria",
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
                name: "Booking software in Nigeria",
                path: "/booking-software-nigeria",
              },
            ]}
          />
          <p className="mt-6 text-[10px] uppercase tracking-[0.32em] text-signal">
            nigeria
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-6xl">
            Booking software for professionals in Nigeria
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-dim sm:text-lg">
            Held gives you one link where Nigerian clients choose a service, pick
            a time, and pay a deposit through Paystack so the date is actually
            booked — not stuck in WhatsApp maybes.
          </p>
        </Reveal>

        <Reveal
          delay={0.05}
          className="mt-10 space-y-8 text-sm leading-relaxed text-dim sm:text-base"
        >
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Built for how Nigerian professionals get booked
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
              Clients pay the deposit through Paystack. The money goes to you.
              Held never takes a percentage of the job. {heldFeeCopy().full},
              billed in USD, separate from the deposit.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Who it is for in Nigeria
            </h2>
            <p className="mt-3">
              Photographers in Lagos and Abuja, tutors, coaches, consultants,
              designers, developers, beauty professionals, and other
              appointment-based businesses. If you sell an hour, Held can hold
              it.
            </p>
            <p className="mt-3">
              Also see{" "}
              <Link
                href="/photographer-booking-nigeria"
                className="text-signal"
              >
                photographer booking in Nigeria
              </Link>{" "}
              and{" "}
              <Link
                href="/calendly-alternative-nigeria"
                className="text-signal"
              >
                Calendly alternative for Nigeria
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

        <HomeFaq title="Questions about Held in Nigeria" items={FAQS} />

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
