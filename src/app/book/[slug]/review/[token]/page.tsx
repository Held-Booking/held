import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { VisitReviewForm } from "@/components/booking/VisitReviewForm";
import { BookBar } from "@/components/booking/BookBar";
import { dict, fill } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { findBookingForReview } from "@/lib/visit-reviews";
import { NOINDEX } from "@/lib/seo";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Leave a review",
  robots: NOINDEX,
};
export const dynamic = "force-dynamic";

export default async function VisitReviewPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) notFound();

  const found = await findBookingForReview(token, slug);
  if (!found) notFound();

  const lang = await getLang();
  const copy = dict(lang).review;
  const completed = found.booking.status === "completed";
  const already = Boolean(found.existing);

  return (
    <main className="book-page relative min-h-dvh overflow-x-hidden bg-void text-paper">
      <BookBar mark lang={lang} />
      <div className="relative z-10 mx-auto w-full max-w-lg px-4 held-below-nav pb-16 sm:px-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
          {copy.kicker}
        </p>
        <h1 className="mt-3 font-display text-3xl tracking-tight sm:text-4xl">
          {fill(copy.title, { name: found.profile.name })}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-dim">{copy.body}</p>

        <div className="mt-8 rounded-[1.5rem] border border-line bg-void-2 p-5 sm:p-7">
          {!completed ? (
            <div className="space-y-4 text-sm leading-relaxed text-dim">
              <p>{fill(copy.notComplete, { name: found.profile.name })}</p>
              <Link href={`/book/${slug}`} className="inline-flex text-signal">
                {copy.back}
              </Link>
            </div>
          ) : already ? (
            <div className="space-y-4 text-center">
              <p className="text-lg font-medium text-paper">{copy.already}</p>
              <p className="text-sm text-dim">
                {fill(copy.rated, { rating: found.existing?.rating ?? 0 })}
              </p>
              <Link
                href={`/book/${slug}`}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-paper px-5 text-sm font-medium text-void"
              >
                {copy.view}
              </Link>
            </div>
          ) : (
            <VisitReviewForm
              slug={slug}
              token={token}
              studioName={found.profile.name}
              defaultName={(found.booking.customer_name as string) || ""}
              copy={copy}
            />
          )}
        </div>
      </div>
    </main>
  );
}
