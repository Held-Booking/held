import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { SiteChrome } from "@/components/marketing/SiteChrome";
import { Reveal } from "@/components/fx/Reveal";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { BRAND, CONTACT, PRICE, SOCIAL_PROFILES } from "@/lib/constants";
import { formatMoney } from "@/lib/utils";
import { absUrl, faqNode, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "About Held",
  description:
    "Held exists because a reply in chat is not a booking. Professionals publish one page. Clients choose a service, pick a time, and pay a deposit. Held Software Limited, Nigeria.",
  path: "/about",
});

const sameAs = SOCIAL_PROFILES.map((item) => item.href).filter(Boolean);

const ABOUT_FAQS = [
  {
    q: "What is Held Software Limited?",
    a: "Held Software Limited is the Nigerian company that makes Held, the booking software at bookheld.app. It is not a bank or a payment company.",
  },
  {
    q: "What is bookheld.app?",
    a: "bookheld.app is the website for Held. Professionals publish a booking page. Clients pay a deposit to hold the date.",
  },
  {
    q: "Is Held a marketplace?",
    a: "No. You bring the client. You keep the booking. Held provides the booking page. Starter is $12 a month or $99 a year. Growth is $29 a month or $239 a year. The deposit is yours.",
  },
  {
    q: "Where is Held available?",
    a: "Held is currently available to professionals in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire. Clients can book from anywhere.",
  },
];

export default function AboutPage() {
  return (
    <SiteChrome>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "AboutPage",
              "@id": `${absUrl("/about")}#page`,
              url: absUrl("/about"),
              name: "About Held",
              description:
                "Held is booking software for professionals. Clients choose a service, pick a time, and pay a deposit so the date is actually booked.",
              isPartOf: { "@id": `${absUrl()}/#website` },
              about: { "@id": `${absUrl()}/#org` },
              mainEntity: { "@id": `${absUrl()}/#app` },
            },
            faqNode(ABOUT_FAQS),
          ],
        }}
      />
      <main className="held-shell held-below-nav mx-auto flex w-full max-w-2xl flex-1 flex-col rounded-[1.75rem] px-5 pb-16 text-center sm:rounded-[2.25rem] sm:px-10 lg:text-start">
        <Reveal>
          <Breadcrumbs items={[{ name: "About Held", path: "/about" }]} />
          <p className="mt-6 text-[10px] uppercase tracking-[0.32em] text-signal">
            held
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-6xl">Why Held exists</h1>
          <p className="mt-4 text-sm leading-relaxed text-dim sm:text-lg">
            Professionals were spending their days negotiating bookings in chat. A yes in WhatsApp still was not a booking.
          </p>
        </Reveal>

        <Reveal delay={0.05} className="mt-10 space-y-8 text-sm leading-relaxed text-dim sm:text-base">
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              The problem
            </h2>
            <p className="mt-3">
              “Are you free Saturday?” “Yes.” “Okay, I’ll confirm.” Then nothing. The professional had already protected the time. The client had not committed to it.
            </p>
            <p className="mt-3">
              Held was built to make that commitment simple. Choose a service. Choose a time. Pay a deposit. Hold the date.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              What Held believes
            </h2>
            <p className="mt-3">
              A reply in chat is not a booking. Chat is for the conversation. Checkout is for the commitment. Do not block the time for a maybe.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              What Held is
            </h2>
            <p className="mt-3">
              Booking software for professionals who sell their time. You get one public page for services, prices, availability, and a deposit. {CONTACT.legalName} builds and operates it. The product name is {BRAND.name}. RC {CONTACT.rcNumber}. Registered in Nigeria.
            </p>
            <p className="mt-3">
              Held’s fee is Starter at {formatMoney(PRICE.monthly)} a month or {formatMoney(PRICE.yearly)} a year, or Growth at {formatMoney(PRICE.growthMonthly)} a month or {formatMoney(PRICE.growthYearly)} a year, billed in USD. Held never takes a percentage of your bookings.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              What Held is not
            </h2>
            <p className="mt-3">
              Not a marketplace. Not an employer. Not a bank. Not a payment company. You bring the client. You keep the booking. Client deposits go through Paystack to the professional’s bank. Held does not hold that money as escrow and is not a party to the job.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Where Held is available
            </h2>
            <p className="mt-3">
              Held is currently available to professionals in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire. Clients can book from anywhere. We launch where payments work reliably, then expand from there.
            </p>
            <p className="mt-3">
              {CONTACT.addressShort}. Support hours: {CONTACT.hours}. Write to{" "}
              <a href={`mailto:${CONTACT.email}`} className="text-signal">
                {CONTACT.email}
              </a>
              . That inbox is for the product, not for a booking with a professional.
            </p>
            <p className="mt-3">
              Read{" "}
              <Link href="/how-it-works" className="text-signal">
                How it works
              </Link>
              {" "}and{" "}
              <Link href="/contact" className="text-signal">
                Contact
              </Link>
              .
            </p>
          </section>
        </Reveal>

        {sameAs.length > 0 ? (
          <p className="mt-8 text-sm text-dim">
            Public profiles are listed on{" "}
            <Link href="/contact" className="text-signal">
              Contact
            </Link>
            .
          </p>
        ) : null}

        <Reveal className="mt-8 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
          <ButtonLink href="/signup" className="w-full sm:w-auto">
            Get your booking page
          </ButtonLink>
          <ButtonLink href="/how-it-works" variant="ghost" className="w-full sm:w-auto">
            How it works
          </ButtonLink>
        </Reveal>
      </main>
    </SiteChrome>
  );
}
