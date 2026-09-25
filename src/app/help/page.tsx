import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/marketing/LegalPage";
import { JsonLd } from "@/components/seo/JsonLd";
import { CONTACT } from "@/lib/constants";
import { heldFeeCopy } from "@/lib/plan";
import { faqNode, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Help",
  description:
    "Held help: deposits, Free and Pro fees, cancellations, calendars, Zoom, reviews, and account access.",
  path: "/help",
});

const HELP_FAQS = [
  {
    q: "Does Held take a commission?",
    a: `Held’s platform fee is 5% on Free and 0% on Pro. ${heldFeeCopy().full} The deposit is yours. Processor fees belong to Paystack.`,
  },
  {
    q: "Where does my client’s deposit go?",
    a: "Clients pay through Paystack. The payment goes to the professional’s bank in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire. Held does not hold job money as escrow.",
  },
  {
    q: "Why hasn’t my deposit arrived?",
    a: "Stay on the success page and refresh once. Paystack sometimes confirms a few seconds after the bank says paid. If it still is not locked, write to hello@bookheld.app from the email used at checkout, with the payment reference. Do not send a second payment until we reply.",
  },
  {
    q: "How do I reschedule a booking?",
    a: "Clients can use the manage link in the confirmation email, while that is still allowed. The deposit stays with the professional.",
  },
  {
    q: "Can my client cancel?",
    a: "Yes, from the manage link in their confirmation email, while that is still allowed. The deposit stays with the professional unless you both agree otherwise outside Held.",
  },
  {
    q: "How do client reviews work?",
    a: "After you mark a visit complete, Held can email the client a private link to leave a 1 to 5 star rating and a short comment. Published reviews show on your public booking page with an average rating.",
  },
  {
    q: "How do I connect Google Calendar?",
    a: "Open Settings after you have a page. Connect Google there. Paid bookings and dates you add by hand can land on that calendar. On Pro, timed events already on that calendar stay off your Held page.",
  },
  {
    q: "How do I connect Zoom?",
    a: "Open Settings, then Calendars, then Connect Zoom. Join links are on Pro.",
  },
];

export default function HelpPage() {
  return (
    <LegalPage kicker="held" title="Help" path="/help">
      <JsonLd data={faqNode(HELP_FAQS)} />
      <p>
        Practical answers for professionals and clients. If you booked someone, write to
        them about the job. Held is not a party to that work.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        What is Held?
      </h2>
      <p>
        Held is booking software by {CONTACT.legalName}. Professionals get one public page.
        Clients choose a service, pick a time, and pay a deposit. Held is not a
        marketplace and not a payment company.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Is a chat reply a booking?
      </h2>
      <p>
        No. The date is held when the deposit is paid through checkout.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Can I try Held without a subscription?
      </h2>
      <p>
        Yes. Free has no monthly charge and a 5% Held fee on successful payments.{" "}
        {heldFeeCopy().pro}. Open the{" "}
        <Link href="/book/kade" className="text-signal">
          live example
        </Link>
        . It cannot take a real deposit. Your own page can, after a bank is on file.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Does Held take a commission?
      </h2>
      <p>
        Held’s platform fee is 5% on Free and 0% on Pro. {heldFeeCopy().full} The deposit
        is yours. Card and transfer fees belong to Paystack.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Where does the deposit go?
      </h2>
      <p>
        Clients pay through Paystack. Funds go to your bank in Nigeria, Ghana, Kenya,
        South Africa, or Côte d’Ivoire. Held does not hold job money as escrow.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Why hasn’t a deposit arrived?
      </h2>
      <p>
        Stay on the success page and refresh once. If it still is not locked, write to{" "}
        {CONTACT.email} from the checkout email with the payment reference. Do not send a
        second payment until we reply.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        The page will not take a deposit
      </h2>
      <p>
        You need a payout bank in a supported country, at least one package, and open
        availability. The demo never charges.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Reschedule or cancel
      </h2>
      <p>
        Clients use the manage link in confirmation mail while that is still allowed. The
        deposit stays with the professional unless you both agree otherwise outside Held.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Client did not show
      </h2>
      <p>
        The deposit already settled to you. Mark the visit as did not show in your
        dashboard. Held does not refund that deposit.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Client reviews and ratings
      </h2>
      <p>
        After you mark a visit complete, Held may email the client a private link to leave
        a 1 to 5 star rating and a short comment. Verified reviews can appear on your
        public page with an average rating (for example 4.9 from 24 reviews). One review
        per completed booking.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        See all my bookings (clients)
      </h2>
      <p>
        Open{" "}
        <Link href="/me" rel="nofollow" className="text-signal">
          Your bookings
        </Link>{" "}
        and enter the email used at checkout. We email a link. No password. The same link
        is in the mail after you pay.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Reminders
      </h2>
      <p>
        Held emails before the date. If a balance is still due, we email again. Email
        reminders are on Free and Pro. WhatsApp reminders and book again notes are on Pro.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Google Calendar
      </h2>
      <p>
        Settings → Calendars → Connect Google. Paid bookings and hand added dates can land
        on that calendar. On Pro, timed events already on that calendar stay off your Held
        page so clients cannot double book.
      </p>

      <h2 id="zoom" className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Zoom
      </h2>
      <p>
        Held is not Zoom. Held asks Zoom for a join link after a deposit is paid. Connect
        in Settings → Calendars. Mark a package as a video call and pick Zoom. Join links
        are on Pro. Disconnect in Held Settings and, if needed, remove Held in the Zoom App
        Marketplace.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Forgot password
      </h2>
      <p>
        Use{" "}
        <Link href="/forgot-password" className="text-signal">
          Reset password
        </Link>
        . We email a link to the address on the account.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Bank not verifying
      </h2>
      <p>
        Use the same name on the Held page as on the bank account. Nigeria accounts need a
        matching NUBAN. If Paystack rejects the bank, fix the number and save again. Write
        to {CONTACT.email} if it still fails after one correct save.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">
        Still stuck
      </h2>
      <p>
        Open{" "}
        <Link href="/contact" className="text-signal">
          Contact
        </Link>{" "}
        or write to{" "}
        <a href={`mailto:${CONTACT.email}`} className="text-signal">
          {CONTACT.email}
        </a>
        . {CONTACT.legalName}, RC {CONTACT.rcNumber}, {CONTACT.addressShort}. Support:{" "}
        {CONTACT.hours}.
      </p>
    </LegalPage>
  );
}
