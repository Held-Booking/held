import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/marketing/LegalPage";
import { JsonLd } from "@/components/seo/JsonLd";
import { CONTACT } from "@/lib/constants";
import { heldFeeCopy } from "@/lib/plan";
import { faqNode, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Held booking help",
  description:
    "Answers for Held booking pages: deposits, commissions, rescheduling, cancellations, Google Calendar, Zoom, and the 14-day trial. For professionals and clients.",
  path: "/help",
});

const HELP_FAQS = [
  {
    q: "Does Held take a commission?",
    a: `No. Held never takes a percentage of your bookings. ${heldFeeCopy().full}. That is Held’s fee, billed in USD. The deposit is yours.`,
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
    q: "What happens if a client doesn’t show?",
    a: "The deposit already landed with you. Mark the visit as did not show in your dashboard. Held does not refund that deposit.",
  },
  {
    q: "How do I connect Google Calendar?",
    a: "Open Settings after you have a page. Connect Google there. Paid bookings and dates you add by hand can land on that calendar. On Growth, and during Start free, timed events already on that calendar stay off your Held page.",
  },
  {
    q: "How do I connect Zoom?",
    a: "Open Settings, then Calendars, then Connect Zoom. Join links are on Growth, and during the 14-day trial.",
  },
];

export default function HelpPage() {
  return (
    <LegalPage kicker="held" title="Help" path="/help">
      <JsonLd data={faqNode(HELP_FAQS)} />
      <p>
        Short answers. If you booked someone, write to them. Held is not a party to the job.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">What is Held?</h2>
      <p>
        Held is booking software by {CONTACT.legalName}. Professionals get one page. Clients choose a service, pick a time, and pay a deposit. Held is not a marketplace and not a payment company.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Is a reply in chat a booking?</h2>
      <p>No. A reply in chat is not a booking. The date is held when the deposit is paid through checkout.</p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Can I try Held without paying?</h2>
      <p>
        Start free for 14 days. Every Growth feature. No credit card required. After 14 days, choose Starter or Growth. Open the{" "}
        <Link href="/book/kade" className="text-signal">
          live example
        </Link>
        . It cannot take a real deposit. Your own page can, after a bank is on file.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Does Held take a commission?</h2>
      <p>
        No. Held never takes a percentage of your bookings. {heldFeeCopy().full}. That is Held’s fee, billed in USD. The deposit is yours. Card and transfer fees belong to Paystack.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Where does my client’s deposit go?</h2>
      <p>
        Clients pay their deposit through Paystack. The payment goes to you, to a bank in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire. Held does not hold job money as escrow.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Why hasn’t my deposit arrived?</h2>
      <p>
        Stay on the success page and refresh once. Paystack sometimes confirms a few seconds after the bank says paid. If it still is not locked, write to {CONTACT.email} from the email you used at checkout, with the payment reference. Do not send a second payment until we reply.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">The page will not take a deposit</h2>
      <p>
        The professional needs a live Held plan, a payout bank in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire, and at least one package and open hours. The demo never charges. After the 14-day trial, new deposits pause until Starter or Growth is paid.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How do I reschedule a booking?</h2>
      <p>
        Clients can use the manage link in the confirmation email, while moving the date is still allowed. The deposit stays with the professional.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Can my client cancel?</h2>
      <p>
        Yes, from the manage link in their confirmation email, while that is still allowed. The deposit stays with the professional unless you both agree otherwise outside Held. Held does not hold job money as escrow.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">What happens if a client doesn’t show?</h2>
      <p>
        The deposit already landed with you through Paystack. Mark the visit as did not show in your dashboard. Held does not refund that deposit.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How do I see all my bookings?</h2>
      <p>
        Open{" "}
        <Link href="/me" rel="nofollow" className="text-signal">
          Your bookings
        </Link>
        {" "}and enter the email you used at checkout. We email a link. No password. The same link is in the mail after you pay.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Will I get a reminder?</h2>
      <p>
        Yes. Held emails before the date. If a rest is still due, we email again. Email reminders are on Starter, Growth, and during Start free. WhatsApp reminders and book-again notes are on Growth, and during Start free. You can also open{" "}
        <Link href="/me" rel="nofollow" className="text-signal">
          Your bookings
        </Link>
        .
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How do I connect Google Calendar?</h2>
      <p>
        Open Settings after you have a page. Connect Google there. Paid bookings and dates you add by hand can land on that calendar. On Growth, and during Start free, timed events already on that calendar stay off your Held page so a client cannot book over them. If you connect after a booking, Held writes upcoming confirmed dates that were missing. Open the Google Calendar app with the same Google account you connected. If connect fails, use the same Google account you added as a test user while Google is in Testing.
      </p>

      <h2 id="zoom" className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How do I connect Zoom?</h2>
      <p>
        Held is not Zoom. Zoom runs the call. Held only asks Zoom for a join link after a deposit is paid.
      </p>
      <p>
        Sign in to Held, open Settings, then Calendars, then Connect Zoom. Sign in to Zoom and tap Allow. You return to Held. Join links are on Growth, and during the 14-day trial.
      </p>
      <p>
        In Packages, mark a package as a video call and pick Zoom. When a client pays the deposit, Held creates a Zoom meeting. The join link is in the confirmation mail and in reminders.
      </p>
      <p>
        Remove from Held: Settings, Calendars, disconnect Zoom. Held stops creating meetings. Meetings already in Zoom stay there until you delete them in Zoom.
      </p>
      <p>
        Remove from Zoom: Zoom App Marketplace, Manage, Added Apps, Held, Remove. Then disconnect Zoom in Held Settings too, so the page does not still say connected.
      </p>
      <p>
        If Connect Zoom fails, open Held on https://www.bookheld.app, not a preview URL. Write to {CONTACT.email} from the email on the Held account. Support hours: {CONTACT.hours}. First reply is usually the same working day.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How do video calls work?</h2>
      <p>
        Mark a package as a video call and pick Google Meet or Zoom. Connect that account in Settings. On Growth, and during the 14-day trial, a paid booking can get a join link in the mail and on the calendar. Starter still takes in-person bookings with a deposit. Held is not Zoom and not Google. Those tools run their own calls.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">I forgot my password</h2>
      <p>
        Use{" "}
        <Link href="/forgot-password" className="text-signal">
          Reset password
        </Link>
        . We email a link to the address on the account.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Bank not verifying</h2>
      <p>
        Use the same name on the Held page as on the bank account. Nigeria accounts need a matching NUBAN. If Paystack rejects the bank, wait for the error on Settings, fix the number, and save again. Write to {CONTACT.email} if it still fails after one correct save.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Who is Held?</h2>
      <p>
        {CONTACT.legalName} makes the software. Read{" "}
        <Link href="/about" className="text-signal">
          About Held
        </Link>
        . If you booked a professional, write to them, not to us.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Still stuck</h2>
      <p>
        Open{" "}
        <Link href="/contact" className="text-signal">
          Contact
        </Link>
        {" "}or write to{" "}
        <a href={`mailto:${CONTACT.email}`} className="text-signal">
          {CONTACT.email}
        </a>
        . {CONTACT.legalName}, RC {CONTACT.rcNumber}, {CONTACT.addressShort}. Support: {CONTACT.hours}. Use the email on your Held account if you run a page.
      </p>
    </LegalPage>
  );
}
