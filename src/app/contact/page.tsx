import type { Metadata } from "next";
import Link from "next/link";
import { SocialLinks } from "@/components/brand/SocialLinks";
import { LegalPage } from "@/components/marketing/LegalPage";
import { CONTACT, visibleSocials } from "@/lib/constants";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Contact Held",
  description:
    "Product support for Held Software Limited. For a booking, contact the professional you reserved.",
  path: "/contact",
});

export default function ContactPage() {
  const socials = visibleSocials();

  return (
    <LegalPage kicker="held" title="Contact" path="/contact">
      <p>
        Use the right inbox for the right question. Held builds the booking software. Held
        is not the professional you booked.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Booking questions
      </h2>
      <p>
        Your reservation is with the professional. For time changes, cancellations,
        location, pricing, or the service itself, contact them using the details on your
        confirmation mail or manage link. Held cannot reschedule or refund a deposit on
        their behalf.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Product support
      </h2>
      <p>
        {CONTACT.legalName}
        <br />
        {CONTACT.address}
        <br />
        RC {CONTACT.rcNumber}
      </p>
      <p>
        Email{" "}
        <a href={`mailto:${CONTACT.email}`} className="text-signal">
          {CONTACT.email}
        </a>
        . Use the address on your Held account so we can locate the correct page. Do not
        send card numbers. Support hours: {CONTACT.hours}. First reply is usually the same
        working day.
      </p>
      <p>
        Company overview:{" "}
        <Link href="/about" className="text-signal">
          About Held
        </Link>
        . Common answers:{" "}
        <Link href="/help" className="text-signal">
          Help
        </Link>
        .
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        If you run a Held page
      </h2>
      <p>
        Forgotten password:{" "}
        <Link href="/forgot-password" className="text-signal">
          Reset password
        </Link>
        . For payout, calendar, plan, or page settings, start in Dashboard → Settings and
        Billing before writing in.
      </p>

      {socials.length > 0 ? (
        <>
          <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
            Public profiles
          </h2>
          <p>
            These accounts are for product updates, not booking support. For a booking,
            contact the professional. For your own page, use the tools above.
          </p>
          <SocialLinks className="mt-4 justify-center lg:justify-start" />
        </>
      ) : null}
    </LegalPage>
  );
}
