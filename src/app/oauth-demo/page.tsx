import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/marketing/LegalPage";
import {
  oauthDemoFileHref,
  oauthDemoFileSrc,
  oauthDemoHasVideo,
} from "@/lib/oauth-demo";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Google Calendar demo",
  description:
    "Public screen recording of Held connecting Google Calendar and writing a booking to that calendar. No login required.",
  path: "/oauth-demo",
});

export default function OauthDemoPage() {
  const src = oauthDemoFileSrc();
  const fileHref = oauthDemoFileHref();
  const ready = oauthDemoHasVideo();

  return (
    <LegalPage kicker="google oauth" title="Google Calendar demo" path="/oauth-demo">
      <p>
        This page is public. No Held account is required to watch it. It shows how Held uses the Google Calendar API after a professional taps Connect Google.
      </p>

      {ready ? (
        <>
          <video
            className="w-full rounded-2xl bg-ink"
            controls
            playsInline
            preload="metadata"
          >
            <source src={src} type="video/mp4" />
          </video>
          <p>
            Direct file, no player:{" "}
            <a href={fileHref} className="break-all text-signal">
              {fileHref}
            </a>
          </p>
        </>
      ) : (
        <p>
          The recording file is not on this deploy yet. When it is, it will play here and also open as a raw MP4 at{" "}
          <a href={fileHref} className="break-all text-signal">
            {fileHref}
          </a>
          .
        </p>
      )}

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">What the recording shows</h2>
      <p>1. The Held homepage at bookheld.app, then sign in to a professional account.</p>
      <p>2. Settings, then Calendars, then Connect Google.</p>
      <p>
        3. Google’s consent screen. Held asks only for{" "}
        <code className="text-paper">https://www.googleapis.com/auth/calendar.events</code>
        {" "}so it can create, update, and delete Held booking events on that calendar.
      </p>
      <p>4. Return to Held with Google connected.</p>
      <p>
        5. A paid booking, or a date added by hand, written to that Google Calendar. The event title is the package name and the client name. The description notes it was booked on Held. A Google Meet package can also receive a Meet join link on that event.
      </p>
      <p>6. Disconnect Google in Settings. Held deletes its refresh token and stops writing events.</p>

      <h2 className="text-xl font-semibold tracking-tight text-paper sm:text-2xl">Privacy</h2>
      <p>
        How Held accesses, stores, shares, and protects Google user data is in{" "}
        <Link href="/privacy" className="text-signal">
          Privacy
        </Link>
        .
      </p>
    </LegalPage>
  );
}
