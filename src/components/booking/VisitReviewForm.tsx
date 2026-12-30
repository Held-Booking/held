"use client";

import { useState, useTransition } from "react";
import { submitClientVisitReview } from "@/app/book/[slug]/review/actions";
import { fill, type Messages } from "@/lib/i18n";
import {
  VISIT_REVIEW_BODY_MAX,
  VISIT_REVIEW_BODY_MIN,
} from "@/lib/visit-reviews";

export function VisitReviewForm({
  slug,
  token,
  studioName,
  defaultName,
  copy,
}: {
  slug: string;
  token: string;
  studioName: string;
  defaultName: string;
  copy: Messages["review"];
}) {
  const [rating, setRating] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  if (done) {
    return (
      <div className="rounded-2xl border border-signal/40 bg-signal/10 px-5 py-6 text-center">
        <p className="text-lg font-medium text-paper">{copy.thanks}</p>
        <p className="mt-2 text-sm leading-relaxed text-dim">
          {fill(copy.published, { name: studioName })}
        </p>
        <a
          href={`/book/${slug}`}
          className="mt-5 inline-flex min-h-12 items-center justify-center rounded-full bg-paper px-5 text-sm font-medium text-void"
        >
          {copy.view}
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
        <p className="text-sm font-medium text-paper">{copy.rating}</p>
        <p className="mt-1 text-sm text-dim">{copy.ratingHint}</p>
        <div className="mt-3 flex justify-center gap-1.5 sm:justify-start" role="radiogroup" aria-label={copy.rating}>
          {[1, 2, 3, 4, 5].map((value) => {
            const on = value <= rating;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={rating === value}
                aria-label={fill(value === 1 ? copy.star : copy.stars, { count: value })}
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
        {copy.yourName}
        <input
          name="displayName"
          required
          maxLength={80}
          defaultValue={defaultName}
          className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper"
        />
      </label>

      <label className="block text-sm text-dim">
        {copy.yourReview}
        <textarea
          name="body"
          required
          minLength={VISIT_REVIEW_BODY_MIN}
          maxLength={VISIT_REVIEW_BODY_MAX}
          rows={5}
          placeholder={fill(copy.placeholder, { name: studioName })}
          className="mt-2 w-full rounded-xl border border-line bg-void px-4 py-3 text-base text-paper placeholder:text-dim/60"
        />
        <span className="mt-1 block text-xs">
          {fill(copy.chars, {
            min: VISIT_REVIEW_BODY_MIN,
            max: VISIT_REVIEW_BODY_MAX,
          })}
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
        {pending ? copy.sending : copy.publish}
      </button>
    </form>
  );
}
