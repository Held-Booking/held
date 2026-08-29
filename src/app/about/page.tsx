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
  title: "Held Software Limited",
  description:
    "Held Software Limited is the Nigerian company behind Held, the booking software at bookheld.app. A deposit holds the date. Not a marketplace. Not a payment company.",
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
    a: "No. Held is software you run. From $12 a month. The deposit is yours. Held takes none of the job.",
  },
  {
    q: "Where can I take deposits?",
    a: "Deposits pay out to banks in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire. Clients can book from anywhere.",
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
              name: "Held Software Limited",
              description:
                "Held Software Limited makes booking software for professionals. A deposit holds the date. Held takes none of the job.",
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
          <Breadcrumbs items={[{ name: "Held Software Limited", path: "/about" }]} />
          <p className="mt-6 text-[10px] uppercase tracking-[0.32em] text-signal">
            held
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-6xl">Held Software Limited</h1>
          <p className="mt-4 text-sm leading-relaxed text-dim sm:text-lg">
            Held is booking software. Professionals publish a page. Clients pick a time and pay a deposit. The date is then real.
          </p>
        </Reveal>

        <Reveal delay={0.05} className="mt-10 space-y-8 text-sm leading-relaxed text-dim sm:text-base">
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Who makes it
            </h2>
            <p className="mt-3">
              {CONTACT.legalName} builds and operates Held. The product name is {BRAND.name}. RC {CONTACT.rcNumber}. Registered in Nigeria.
            </p>
            <p className="mt-3">
              {CONTACT.addressShort}
            </p>
            <p className="mt-3">
              Support hours: {CONTACT.hours}. Write to{" "}
              <a href={`mailto:${CONTACT.email}`} className="text-signal">
                {CONTACT.email}
              </a>
              . That inbox is for the product, not for a booking with a professional.
            </p>
            <p className="mt-3">
              Professionals who take deposits in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire. Clients can book from anywhere. We grow by trade, then by city.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              What Held is
            </h2>
            <p className="mt-3">
              Software as a service. You get a public booking page, packages, hours, and checkout for a deposit. Held’s fee is Starter at {formatMoney(PRICE.monthly)} a month or {formatMoney(PRICE.yearly)} a year, or Growth at {formatMoney(PRICE.growthMonthly)} a month or {formatMoney(PRICE.growthYearly)} a year, billed in USD. Held takes none of the job.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              What Held is not
            </h2>
            <p className="mt-3">
              Not a marketplace. Not an employer. Not a bank. Not a payment service provider. Client deposits go through Paystack to the professional’s bank. Held does not hold that money as escrow and is not a party to the job.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Where it works
            </h2>
            <p className="mt-3">
              Open a page in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire. Deposits run on Paystack to your bank. Clients can book from anywhere. Read{" "}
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
            Get your page
          </ButtonLink>
          <ButtonLink href="/how-it-works" variant="ghost" className="w-full sm:w-auto">
            How it works
          </ButtonLink>
        </Reveal>
      </main>
    </SiteChrome>
  );
}
