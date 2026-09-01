import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/LegalPage";
import { CONTACT } from "@/lib/constants";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Privacy",
  description:
    "What Held collects, who we share Google user data with, how we protect sensitive data, and how to ask us to change or delete it.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage kicker="legal" title="Privacy" path="/privacy">
      <p>Last updated 1 September 2026.</p>
      <p>
        Your information belongs to you. This page explains what Held collects, why we need it, who processes it, and what you can ask us to change or delete. It applies to people who create a Held page and to people who book through one. Held is booking software. We are not a marketplace and we do not sell personal data. The controller is {CONTACT.legalName}, {CONTACT.addressShort}. Write to{" "}
        <a href={`mailto:${CONTACT.email}`} className="text-signal">
          {CONTACT.email}
        </a>
        .
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Who this covers</h2>
      <p>
        A professional is anyone who creates a Held page to take bookings. A client is anyone who uses that page to reserve time and pay a deposit. Both groups have a right to clear information about their data, regardless of country, language, or how they pay.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">What we collect</h2>
      <p>
        From professionals we store the name shown on the page, the public link, country, timezone, currency, hours, packages, optional intro and photo, WhatsApp number if provided, and payout bank details entered in Settings. Login is handled by Supabase Auth with email and password, or with Google. You can turn on an optional authenticator code in Settings. A session cookie keeps you signed in on this device. If you connect Google Calendar, we store a refresh token so new bookings can be written to that calendar. You can disconnect Google in Settings. If you connect Zoom, we store a refresh token so Zoom packages can get a join link. You can disconnect Zoom in Settings. Password reset mail is sent by Held through Resend. If the password, payout bank, or WhatsApp number on the account changes, Held emails that address.
      </p>
      <p>
        From clients we store name, email, phone or WhatsApp if provided, the package and time booked, deposit amount, and payment status. We do not store full card numbers. Paystack handles the card or transfer.
      </p>
      <p>
        We also store technical logs needed to run the service, such as sign in time and basic device data used to keep the session secure. We do not use that data to build advertising profiles. Language uses a cookie on this device. The professional dashboard can store a theme cookie (light, dark, or follow the device) on this device only. Public pages stay light.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Why we collect it</h2>
      <p>
        We use this information to create and run the booking page, to take and confirm deposits, to show the professional who is booked, to send booking mail when email sending is turned on, including a reminder before the date, a note if a rest is due, and a book-again note after a visit, and to display a WhatsApp link so the two of you can talk about the job. We do not use client details to market other products.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Who else can see it</h2>
      <p>
        The public booking page shows the professional’s name, photo if added, packages, prices, and open times. It does not show bank account numbers, login details, or a client’s private contact information to strangers.
      </p>
      <p>
        Paystack processes payments. Supabase stores application data. Resend sends mail when that service is connected. Google Calendar receives booking times only if the professional chooses to connect Google. Zoom receives meeting times only if the professional chooses to connect Zoom. If you paste text to draft packages, that text is used only to suggest packages for your page. If an optional writing key is configured, that text may be sent to that provider to draft the packages, then discarded. Each of those providers processes data to provide that function, not to sell it for us.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Google user data</h2>
      <p>
        Held uses Google in two separate ways. Signing in with Google, through Supabase Auth, receives the Google account email and name so we can create or open a Held login. Connecting Google Calendar is optional and is a different action in Settings. That connection uses the Google Calendar API scope{" "}
        <code className="text-paper">https://www.googleapis.com/auth/calendar.events</code>
        . With that scope Held can create, read, update, and delete calendar events that Held itself writes: paid bookings and dates added by hand. An event title is the package name and the client name. The description can include the client email and a note that it was booked on Held. For a Google Meet package, Held may ask Calendar to attach a Meet conference and then store the join link on the booking. Held does not read the rest of the calendar to build a profile, send ads, or train models.
      </p>
      <p>
        Held stores a Google refresh token on the professional’s Held profile so the server can write those events later. Access tokens are requested from Google when a write is needed, then discarded. Tokens never go to the browser, never appear in a data export, and are not shown in Settings. Disconnect Google in Settings deletes Held’s copy of the refresh token. You can also revoke Held in your Google Account. Closing the Held account deletes the token with the rest of the login.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Who we share, transfer, or disclose Google user data to</h2>
      <p>
        Held does not sell Google user data. We do not share, transfer, or disclose Google user data to advertisers, data brokers, or other apps for their own use. We share or transfer it only as needed to run the feature the professional asked for:
      </p>
      <p>
        Google. Held transfers event titles, times, time zone, optional location, and description to Google Calendar through Google’s APIs, onto the calendar the professional connected. If a Meet join link is created, that link comes from Google. Signing in with Google also sends the person back to Held through Google’s sign-in flow.
      </p>
      <p>
        Supabase. Supabase is our database and auth processor. It stores the Google refresh token, the Google calendar id if set, and the Held booking records that those events refer to. Supabase does not use that data for its own advertising.
      </p>
      <p>
        Resend. If booking mail is turned on, a Google Meet join link created from Calendar may be disclosed in transactional mail to that professional and that client, so both can join the call. Resend is a mail processor. It is not given the Google refresh token.
      </p>
      <p>
        Paystack and Zoom do not receive Google Calendar data or Google tokens. Zoom is a separate optional connection. Held staff can access Google tokens only as needed to operate or repair the service, under the access controls below. We do not disclose Google user data in response to a request unless the law requires it, and then only the minimum required.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How we protect sensitive data</h2>
      <p>
        Sensitive data on Held includes Google refresh tokens, Zoom refresh tokens, payout bank details, passwords, authenticator secrets, and recovery codes. Protection mechanisms: all Held pages and APIs are served over HTTPS, so data is encrypted in transit with TLS. Application data, including tokens, sits in a Postgres database hosted by Supabase, which encrypts data at rest. Row Level Security restricts professional rows to that account. Calendar and Zoom API calls run only on the server, using a service role key that is not shipped to the browser. Refresh tokens are omitted from account exports. Bank details and password changes require a second authenticator factor when that lock is on. Recovery codes are stored as hashes, not as the codes shown once in Settings. Sessions use cookies on this device. You can sign out other devices, disconnect Google or Zoom, or close the account. Held does not use Google user data to train AI or machine-learning models, and does not allow others to do so. Held’s use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Mail and WhatsApp</h2>
      <p>
        After a deposit, Held may email the professional and the client, and may show a WhatsApp link. Held may also write before the date, if a rest is still due, and after a visit so the client can book again. If the package is a video call, that mail may include a Google Meet or Zoom join link. Those messages exist so the booking is real and so you can reach each other. They are not advertising. You can stop extra product mail by asking from the email on the account. Transactional booking mail may still be needed for a paid reservation. If you run a page, we may ask for one sentence about Held after a booked time ends. Submitting that sentence can show it on bookheld.app.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">How long we keep it</h2>
      <p>
        Account and booking records stay while the page is open and for as long as we need them to show history, handle disputes, or meet accounting and legal duties. In Settings you can download a copy of your page data, or close the account. Closing it deletes the page, bookings we hold, the photo, and the login. Payment processors and banks may keep records they are required to keep even after we delete the Held page. You can also write from the email on that account if you cannot use Settings.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Your choices</h2>
      <p>
        Professionals can change page details, bank details, and calendar connection in Settings. They can turn on an extra authenticator lock, sign out other devices, download their data, or close the account there. Clients can use the manage link sent after a booking to move or cancel where that is still allowed. You may ask what we hold about you, ask us to correct it, or ask us to delete it, subject to records we must keep. We will not refuse a request because of language, disability, or which country you work in.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Children</h2>
      <p>
        Held is meant for adults who offer or book professional time. Do not create an account or book on behalf of a child without a lawful basis. If we learn that we hold a child’s data without that basis, we will delete it.
      </p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Changes</h2>
      <p>
        If this notice changes in a way that affects you, we will update the date on this page. The current text is the one that applies. This notice is written in English. Other languages in the product are for using Held, not a replacement for this text.
      </p>
    </LegalPage>
  );
}
