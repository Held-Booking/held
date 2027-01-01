import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EMAIL_SAMPLES } from "./samples";

export const metadata: Metadata = {
  title: "Email review",
  robots: { index: false, follow: false },
};

const LABELS: Record<keyof typeof EMAIL_SAMPLES, string> = {
  welcome: "Welcome",
  confirmed: "Booking confirmed",
  reminder: "Upcoming booking",
};

export default function EmailReviewPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-medium tracking-tight">Email review</h1>
      <p className="mt-2 text-sm leading-relaxed text-dim">
        Sample Held emails using the redesigned layout. These are previews only.
      </p>
      <div className="mt-8 space-y-10">
        {(Object.keys(EMAIL_SAMPLES) as Array<keyof typeof EMAIL_SAMPLES>).map(
          (id) => (
            <section key={id}>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-medium">{LABELS[id]}</h2>
                <a
                  href={`/email-review/${id}`}
                  className="text-sm text-signal hover:underline"
                >
                  Open full email
                </a>
              </div>
              <iframe
                title={LABELS[id]}
                srcDoc={EMAIL_SAMPLES[id].html}
                className="h-[68rem] w-full rounded-2xl border border-line bg-white"
              />
            </section>
          ),
        )}
      </div>
    </main>
  );
}
