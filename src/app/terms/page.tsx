import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/LegalPage";
import { CONTACT } from "@/lib/constants";
import { heldFeeCopy } from "@/lib/plan";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Terms",
  description:
    "Terms of service for Held Software Limited: booking pages, deposits, plans, and acceptable use.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage kicker="legal" title="Terms of service" path="/terms">
      <p>Effective 25 September 2026.</p>
      <p>
        These Terms of Service (“Terms”) are a binding agreement between you and{" "}
        {CONTACT.legalName} (“Held”, “we”, “us”) when you create a booking page, book a
        page, or otherwise use bookheld.app and related services (the “Service”).
      </p>
      <p>
        Held provides booking software. Professionals publish a public page. Clients
        select a service, choose a time, and pay a deposit to reserve that time. Held is
        not a marketplace, not an employer, and not a party to the service agreement
        between the professional and the client.
      </p>
      <p>
        {CONTACT.legalName}, {CONTACT.addressShort}.{" "}
        <a href={`mailto:${CONTACT.email}`} className="text-signal">
          {CONTACT.email}
        </a>
        .
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        1. Eligibility
      </h2>
      <p>
        You must be legally able to enter a contract in your jurisdiction and able to
        offer or accept a booking in good faith. You may not use the Service to
        discriminate unlawfully, to defraud anyone, or to harass or harm anyone.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        2. Professional accounts
      </h2>
      <p>
        If you create a page, you are solely responsible for your services, prices,
        availability, descriptions, photos, policies, and the work you deliver. Clients
        book you, not Held. You must keep login credentials secure and keep payout
        details accurate. Disputes about the quality or delivery of work are between you
        and the client. Held may show system records. Held does not reperform the work
        or judge its quality.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        3. Bookings and deposits
      </h2>
      <p>
        A booking is reserved when the deposit is successfully paid through checkout,
        not when someone sends a message. Card and transfer payments are processed by
        Paystack. Deposits may pay out to a bank account in Nigeria, Ghana, Kenya, South
        Africa, or Côte d’Ivoire when a verified payout bank is on file. Until a payout
        bank is saved, a deposit may settle to Held’s Paystack account and require
        manual movement.
      </p>
      <p>
        Held’s platform fee applies only to amounts successfully processed through Held,
        according to your plan: {heldFeeCopy().full}. Payment processor fees are separate.
        Pro subscription is billed in USD and may require an international card or USD
        balance on Paystack. Free remains available for deposits with the Free fee. If
        Pro lapses, new payments use Free pricing. Historical fees are not recalculated.
        Confirmed bookings remain. Changing plans does not delete packages, series, or
        portal data.
      </p>
      <p>
        Cancellation and reschedule rules follow what the professional configured and
        what the client manage link still allows. The deposit remains with the
        professional unless you both agree otherwise outside Held. Held is not an escrow
        service.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        4. Client reviews
      </h2>
      <p>
        After a completed visit, Held may invite the client to leave a star rating and
        written review. Reviews tied to a verified booking may appear on the
        professional’s public page with an average rating. False, abusive, or unlawful
        reviews may be removed. Professionals may not coerce or fabricate reviews.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        5. Demonstration page
      </h2>
      <p>
        The public demonstration page cannot collect a real deposit and is not an offer
        of professional services.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        6. Acceptable use
      </h2>
      <p>
        You may not use Held to collect payment for illegal goods or services, to
        impersonate another person, to abuse payment networks, or to attack the Service.
        We may close a page used for fraud, abuse, or unlawful activity. We will not
        close a page because of race, religion, gender, disability, language, or who you
        serve, unless the use itself is unlawful.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        7. Availability and changes
      </h2>
      <p>
        We work to keep the Service available. We do not guarantee uninterrupted access.
        We may change features, pricing, and these Terms. The current text on this page
        controls. Continued use after the effective date constitutes acceptance. These
        Terms are not legal advice. Local consumer or payment rules may also apply.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        8. Language
      </h2>
      <p>
        The product may be available in several languages. These Terms are in English. If
        a translation conflicts with this page, this English text controls.
      </p>
    </LegalPage>
  );
}
