import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/marketing/LegalPage";
import { CONTACT } from "@/lib/constants";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Security",
    description:
    "How Held handles Paystack deposits, login, calendar credentials, and account deletion. Your card details do not pass through Held.",
  path: "/security",
});

export default function SecurityPage() {
  return (
    <LegalPage kicker="held" title="Security" path="/security">
      <p>
        Held is booking software. We store what we need to run a page and a deposit. Your card details do not pass through Held. We do not store full card numbers.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Payments</h2>
      <p>
        Payments are processed by Paystack. Held does not store full card numbers. Deposits pay out to banks in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Accounts</h2>
      <p>
        Login uses email and a password, or Google. You can add an optional authenticator app in Settings. Recovery codes are shown once when you turn that lock on. A session cookie keeps you signed in on this device. You can sign out other devices from Settings. Password reset mail, and notices when the password, payout bank, or WhatsApp number changes, go only to the address on the account. Clients do not get a Held professional account. They open a link we email to the address used at checkout. Reminder and book-again mail also go to that address.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Calendar</h2>
      <p>
        If you connect Google Calendar, we store a refresh token on the server so new bookings can be written there. The scope is calendar.events. Virtual Google Meet packages can also get a join link on that event. Tokens never go to the browser. You can disconnect Google in Settings, which deletes Held’s copy of the token. If you connect Zoom, we store a refresh token so Zoom packages can get a join link. You can disconnect Zoom in Settings. A public recording of the Google connect flow is on{" "}
        <Link href="/oauth-demo" className="text-signal">
          Google Calendar demo
        </Link>
        .
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How we protect sensitive data</h2>
      <p>
        HTTPS and TLS encrypt data in transit. Supabase encrypts the database at rest. Row Level Security keeps one professional’s rows from another. Refresh tokens, bank details, and authenticator secrets stay on the server. Exports omit OAuth tokens. Recovery codes are stored as hashes. You can add an authenticator lock, sign out other devices, disconnect Google or Zoom, or close the account. Held does not sell Google user data and does not use it to train AI models. The full list of who we share Google user data with is on{" "}
        <Link href="/privacy" className="text-signal">
          Privacy
        </Link>
        .
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Platform controls</h2>
      <p>
        Passwords are hashed by Supabase Auth, not stored in plain text on Held. Database access uses parameterized queries through Supabase, with Row Level Security on every table. Public API routes are rate limited. Login, signup, and password reset are rate limited per IP. Cross origin API calls are blocked except from bookheld.app and localhost during development. Security headers (HSTS, CSP, frame denial, nosniff) are set on every page. Sessions refresh on each request and expire on Supabase’s JWT schedule. Dependency updates are reviewed weekly through Dependabot.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">What the public page shows</h2>
      <p>
        Name, photo if you add one, packages, prices, and open times. Not bank numbers, not login details, not a client’s private contact to strangers.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Delete an account</h2>
      <p>
        In Settings, download a copy of your data or close the account. Closing it removes the page, bookings we hold, the photo, and the login. You can also write from the email on that account to{" "}
        <a href={`mailto:${CONTACT.email}`} className="text-signal">
          {CONTACT.email}
        </a>
        . The full notice is on{" "}
        <Link href="/privacy" className="text-signal">
          Privacy
        </Link>
        .
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Held</h2>
      <p>
        {CONTACT.legalName}
        <br />
        {CONTACT.addressShort}
        <br />
        <a href={`mailto:${CONTACT.email}`} className="text-signal">
          {CONTACT.email}
        </a>
      </p>
    </LegalPage>
  );
}