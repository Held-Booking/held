import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { SiteChrome } from "@/components/marketing/SiteChrome";
import { Reveal } from "@/components/fx/Reveal";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { HomeFaq } from "@/components/marketing/HomeFaq";
import { DEMO_SLUG } from "@/lib/constants";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { heldFeeCopy } from "@/lib/plan";
import { faqNode, howToNode, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "How Held booking works",
  description:
    "Share one booking page. Clients choose a service, pick a time, and pay a deposit. Chat stays the conversation. Checkout is the commitment. For professionals in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire.",
  path: "/how-it-works",
});

const FAQS = [
  {
    q: "Is Held like Calendly?",
    a: "Calendly is a calendar and scheduling tool. Held is a booking page that combines scheduling with a deposit. The deposit is what turns a maybe into a booking.",
  },
  {
    q: "Is Held like WhatsApp?",
    a: "WhatsApp is where you talk to the client. Held is where they book. Chat can stay the conversation. Checkout is for the commitment. Held does not replace WhatsApp.",
  },
  {
    q: "Is Held a marketplace?",
    a: `No. Held is not a marketplace competing for your clients. You bring the client. You keep the booking. Held provides the booking page, the schedule, and the deposit. ${heldFeeCopy().full}. The deposit is yours.`,
  },
  {
    q: "What if they do not show?",
    a: "The deposit already landed with you through Paystack. Held does not hold it as escrow. You mark the visit in your dashboard. Refunds, if any, are between you and the client.",
  },
];

export default async function HowItWorksPage() {
  const t = dict(await getLang());
  return (
    <SiteChrome>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [howToNode(), faqNode(FAQS)],
        }}
      />
      <main className="held-shell held-below-nav mx-auto flex w-full max-w-2xl flex-1 flex-col rounded-[1.75rem] px-5 pb-16 text-center sm:rounded-[2.25rem] sm:px-10 lg:text-start">
        <Reveal>
          <Breadcrumbs items={[{ name: "How it works", path: "/how-it-works" }]} />
          <p className="mt-6 text-[10px] uppercase tracking-[0.32em] text-signal">
            held
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-6xl">How Held booking works</h1>
          <p className="mt-4 text-sm leading-relaxed text-dim sm:text-lg">
            A reply in chat is not a booking. Held is one link where clients choose a service, pick a time, and pay a deposit so the date is actually booked.
          </p>
        </Reveal>

        <Reveal delay={0.03} className="mt-8">
          <ol className="grid gap-3 sm:grid-cols-3">
            {[
              { step: "1", title: "Share your link", body: "Send your Held page in chat, email, or bio." },
              { step: "2", title: "They choose and pay", body: "Service, date, time, and deposit in one flow." },
              { step: "3", title: "The date is held", body: "Deposit confirms the booking. You get on with the work." },
            ].map((item) => (
              <li
                key={item.step}
                className="held-shell rounded-[1.25rem] px-4 py-5 text-start sm:px-5"
              >
                <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
                  {item.step}
                </p>
                <p className="mt-2 text-base font-medium text-paper">{item.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-dim">{item.body}</p>
              </li>
            ))}
          </ol>
        </Reveal>

        <Reveal delay={0.05} className="mt-10 space-y-8 text-sm leading-relaxed text-dim sm:text-base">
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              A reply in chat is not a booking
            </h2>
            <p className="mt-3">
              They said Saturday works. You blocked the afternoon. Then they disappeared. Held changes the rule: no deposit, no booking.
            </p>
          </section>
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Chat is for the conversation. Checkout is for the commitment.
            </h2>
            <p className="mt-3">
              Held does not need to replace WhatsApp, Instagram, or email. Those stay where you talk. Your Held link is where they choose, pay, and hold the date.
            </p>
          </section>
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Four steps
            </h2>
            <ol className="mt-4 space-y-4 text-start">
              <li>
                <p className="font-medium text-paper">1. Share your link</p>
                <p className="mt-1">
                  Send your Held link in WhatsApp, Instagram, email, or anywhere clients find you.
                </p>
              </li>
              <li>
                <p className="font-medium text-paper">2. They choose</p>
                <p className="mt-1">
                  Your client chooses the service, date, and time.
                </p>
              </li>
              <li>
                <p className="font-medium text-paper">3. They pay</p>
                <p className="mt-1">
                  The deposit confirms the booking. Card, transfer, or USSD where Paystack allows it. Deposits pay out to banks in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire. Clients can book from anywhere.
                </p>
              </li>
              <li>
                <p className="font-medium text-paper">4. You get on with the work</p>
                <p className="mt-1">
                  The booking lands in your schedule. The client gets confirmation. You can connect Google Calendar so new bookings land there. WhatsApp stays for the work, not for hunting a yes.
                </p>
              </li>
            </ol>
          </section>
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              If you sell your time
            </h2>
            <p className="mt-3">
              Photographers, tutors, coaches, consultants, designers, developers, beauty professionals, technicians, and other appointment-based professionals. Held is currently available to professionals in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire. Clients can book from anywhere. We launch where payments work reliably, then expand from there.
            </p>
          </section>
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Your money stays yours
            </h2>
            <p className="mt-3">
              Clients pay their deposit through Paystack. The payment goes to you. Held never takes a percentage of your bookings. {heldFeeCopy().full}, billed in USD. Processor fees stay with Paystack.
            </p>
          </section>
          <section>
            <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
              Start free first
            </h2>
            <p className="mt-3">
              Start free for 14 days. Every Growth feature. No credit card required. After 14 days, choose Starter or Growth. Open the{" "}
              <Link href={`/book/${DEMO_SLUG}`} className="text-signal">
                live example
              </Link>
              . It cannot take a real deposit. Your own page can, after a bank is on file.
            </p>
          </section>
        </Reveal>

        <HomeFaq title={t.home.faqTitle} items={FAQS} />

        <Reveal className="mt-4 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
          <ButtonLink href="/signup" className="w-full sm:w-auto">
            Get your booking page
          </ButtonLink>
          <ButtonLink href={`/book/${DEMO_SLUG}`} variant="ghost" className="w-full sm:w-auto">
            See a live example
          </ButtonLink>
        </Reveal>
      </main>
    </SiteChrome>
  );
}
