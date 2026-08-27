import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/marketing/LegalPage";
import { JsonLd } from "@/components/seo/JsonLd";
import { CONTACT } from "@/lib/constants";
import { faqNode, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Held booking help",
  description:
    "Help for Held Software Limited booking pages on bookheld.app. Deposits, passwords, banks in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire, and what happens if a client cancels.",
  path: "/help",
});

const HELP_FAQS = [
  {
    q: "What is Held?",
    a: "Held is booking software by Held Software Limited. The site is bookheld.app. A deposit holds the date. Held is not a marketplace and not a payment company.",
  },
  {
    q: "Is a chat a booking?",
    a: "No. A booking is held when the deposit is paid through checkout.",
  },
  {
    q: "Can I try Held without paying?",
    a: "Open the demo. It cannot take a real deposit. Your own page has 14 days, then Starter $12 or Growth $29 a month.",
  },
  {
    q: "Where do deposits go?",
    a: "To the professional’s bank, through Paystack, in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire. Held takes none of the job.",
  },
  {
    q: "I cancelled. Where is the deposit?",
    a: "The deposit stays with the professional unless you both agree otherwise outside Held. Held does not hold job money as escrow.",
  },
  {
    q: "Does Held take a cut of the job?",
    a: "No. Starter is $12 a month or $99 a year. Growth is $29 a month or $239 a year. That is Held’s fee, billed in USD, separate from the deposit.",
  },
  {
    q: "How do I see all my bookings?",
    a: "Open Your bookings and enter the email you used at checkout. We email a link. No password. The same link is in the mail after you pay.",
  },
  {
    q: "Will I get a reminder?",
    a: "Yes. Held writes before the date. If a rest is still due, we write again. After the visit, we may write so you can book again. You can also open Your bookings.",
  },
  {
    q: "How do video calls work?",
    a: "Mark a package as a video call and pick Google Meet or Zoom. Connect that account in Settings. When the deposit is paid, Held makes a join link and puts it in the mail, WhatsApp, and the calendar.",
  },
  {
    q: "Can I connect Google Calendar?",
    a: "Yes. Open Settings after you have a page. New paid bookings can land on that calendar.",
  },
  {
    q: "Can I connect Apple Calendar?",
    a: "Yes. Apple has no calendar login like Google. Make an app password at appleid.apple.com, then connect in Settings. Held is not Apple. Clients still get a calendar file after they pay.",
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
        Held is booking software by {CONTACT.legalName}. The site is bookheld.app. A deposit holds the date. Held is not a marketplace and not a payment company.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Is a chat a booking?</h2>
      <p>No. A booking is held when the deposit is paid through checkout.</p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Can I try Held without paying?</h2>
      <p>
        Open the{" "}
        <Link href="/book/kade" className="text-signal">
          demo
        </Link>
        . It cannot take a real deposit. Your own page has 14 days, then Starter $12 or Growth $29 a month.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">I forgot my password</h2>
      <p>
        Use{" "}
        <Link href="/forgot-password" className="text-signal">
          Reset password
        </Link>
        . We email a link to the address on the account.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">The page will not take a deposit</h2>
      <p>
        The professional needs a live Held plan, a payout bank in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire, and at least one package and open hours. The demo never charges.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Where do deposits go?</h2>
      <p>
        To the professional’s bank through Paystack, in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire. Held takes none of the job. Starter $12 or Growth $29 a month is Held’s fee, billed in USD, separate from the deposit. Card and transfer fees belong to Paystack.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">I cancelled. Where is the deposit?</h2>
      <p>
        The deposit stays with the professional unless you both agree otherwise outside Held. Held does not hold job money as escrow.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Does Held take a cut?</h2>
      <p>
        No. Starter is $12 a month or $99 a year. Growth is $29 a month or $239 a year. That is Held’s fee. The deposit is yours. Card and transfer fees belong to Paystack.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How do I see all my bookings?</h2>
      <p>
        Open{" "}
        <Link href="/me" className="text-signal">
          Your bookings
        </Link>
        {" "}and enter the email you used at checkout. We email a link. No password. The same link is in the mail after you pay.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Will I get a reminder?</h2>
      <p>
        Yes. Held writes before the date. If a rest is still due, we write again. After the visit, we may write so you can book again. You can also open{" "}
        <Link href="/me" className="text-signal">
          Your bookings
        </Link>
        .
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How do video calls work?</h2>
      <p>
        Mark a package as a video call and pick Google Meet or Zoom. Connect that account in Settings. When the deposit is paid, Held makes a join link and puts it in the mail, WhatsApp, and the calendar. Held is not Zoom and not Google. Those tools run their own calls.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">I paid but it is not locked</h2>
      <p>
        Stay on the success page and refresh once. Paystack sometimes confirms a few seconds after the bank says paid. If it still says not locked, write to {CONTACT.email} from the email you used at checkout, with the payment reference. Do not send a second payment until we reply.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Bank not verifying</h2>
      <p>
        Use the same name on the Held page as on the bank account. Nigeria accounts need a matching NUBAN. If Paystack rejects the bank, wait for the error on Settings, fix the number, and save again. Write to {CONTACT.email} if it still fails after one correct save.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Google Calendar</h2>
      <p>
        Open Settings after you have a page. Connect Google there. New paid bookings can land on that calendar. If connect fails, use the same Google account you added as a test user while Google is in Testing.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Apple Calendar</h2>
      <p>
        Apple has no calendar login like Google. Make an app password at appleid.apple.com, then connect in Settings with your Apple ID and that password. New paid bookings can land on that calendar. Held is not Apple. Clients still get a calendar file on the success page after they pay.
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