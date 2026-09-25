"use client";

import { useState, useTransition } from "react";
import { submitClientVisitReview } from "@/app/book/[slug]/review/actions";
import {
  VISIT_REVIEW_BODY_MAX,
  VISIT_REVIEW_BODY_MIN,
} from "@/lib/visit-reviews";

export function VisitReviewForm({
  slug,
  token,
  studioName,
  defaultName,
}: {
  slug: string;
  token: string;
  studioName: string;
  defaultName: string;
}) {
  const [rating, setRating] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  if (done) {
    return (
      <div className="rounded-2xl border border-signal/40 bg-signal/10 px-5 py-6 text-center">
        <p className="text-lg font-medium text-paper">Thank you</p>
        <p className="mt-2 text-sm leading-relaxed text-dim">
          Your review for {studioName} is published on their booking page.
        </p>
        <a
          href={`/book/${slug}`}
          className="mt-5 inline-flex min-h-12 items-center justify-center rounded-full bg-paper px-5 text-sm font-medium text-void"
        >
          View booking page
        </a>
      </div>
    );
  }

  return (
    <form
      className="space-y-5"
      action={(formData) => {
        setError(null);
        startTransition(async () => {
          formData.set("rating", String(rating));
          const result = await submitClientVisitReview(formData);
          if (result?.error) setError(result.error);
          else setDone(true);
        });
      }}
    >
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="token" value={token} />

      <div>
        <p className="text-sm font-medium text-paper">Rating</p>
        <p className="mt-1 text-sm text-dim">Tap a star from 1 (poor) to 5 (excellent).</p>
        <div className="mt-3 flex justify-center gap-1.5 sm:justify-start" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((value) => {
            const on = value <= rating;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={rating === value}
                aria-label={`${value} star${value === 1 ? "" : "s"}`}
                onClick={() => setRating(value)}
                className={`flex h-12 w-12 items-center justify-center rounded-xl text-2xl transition-colors ${
                  on ? "bg-signal/15 text-signal" : "bg-mist text-dim"
                }`}
              >
                ★
              </button>
            );
          })}
        </div>
      </div>

      <label className="block text-sm text-dim">
        Your name on the review
        <input
          name="displayName"
          required
          maxLength={80}
          defaultValue={defaultName}
          className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper"
        />
      </label>

      <label className="block text-sm text-dim">
        Your review
        <textarea
          name="body"
          required
          minLength={VISIT_REVIEW_BODY_MIN}
          maxLength={VISIT_REVIEW_BODY_MAX}
          rows={5}
          placeholder={`What stood out about your visit with ${studioName}?`}
          className="mt-2 w-full rounded-xl border border-line bg-void px-4 py-3 text-base text-paper placeholder:text-dim/60"
        />
        <span className="mt-1 block text-xs">
          {VISIT_REVIEW_BODY_MIN} to {VISIT_REVIEW_BODY_MAX} characters.
        </span>
      </label>

      {error ? (
        <p className="rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">{error}</p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
      >
        {pending ? "Sending..." : "Publish review"}
      </button>
    </form>
  );
}
