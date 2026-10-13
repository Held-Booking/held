"use client";

import { Star } from "@/components/brand/icons";
import { useState, useTransition } from "react";
import { hideReviewPrompt, saveHeldReview } from "@/app/dashboard/actions";
import {
  publicRating,
  REVIEW_BODY_MAX,
  REVIEW_BODY_MIN,
  reviewBodyMessage,
} from "@/lib/review-public";

export type HeldReviewDraft = {
  body: string;
  displayName: string;
  trade: string;
  city: string;
  rating: number;
};

export function ReviewAsk({
  displayName,
  initial,
  allowDismiss = true,
  compact = false,
  persistDismiss = true,
  onSaved,
  onDismissed,
}: {
  displayName: string;
  initial?: HeldReviewDraft | null;
  allowDismiss?: boolean;
  compact?: boolean;
  persistDismiss?: boolean;
  onSaved?: () => void;
  onDismissed?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const [rating, setRating] = useState(() => publicRating(initial?.rating ?? 5));
  const [body, setBody] = useState(initial?.body ?? "");
  const [tried, setTried] = useState(false);
  const editing = Boolean(initial?.body);
  const length = body.trim().length;
  const bodyHint = reviewBodyMessage(length);
  const showBodyWarn = Boolean(bodyHint) && (tried || body.length > 0);
  const field =
    "mt-1.5 min-h-12 w-full rounded-xl border bg-void px-3 text-base text-paper placeholder:text-dim/60";

  if (done) {
    return (
      <p className="mt-4 text-sm text-dim">
        Saved. It can show on bookheld.app.
      </p>
    );
  }

  return (
    <form
      className={
        compact
          ? "mt-5 text-start"
          : "mx-auto mt-0 max-w-md rounded-2xl border border-line bg-void-2 p-4 text-start lg:mx-0"
      }
      action={(formData) => {
        setTried(true);
        setError(null);
        if (reviewBodyMessage(String(formData.get("body") ?? "").trim().length)) {
          return;
        }
        startTransition(async () => {
          const result = await saveHeldReview(formData);
          if (result?.error) setError(result.error);
          else {
            setDone(true);
            onSaved?.();
          }
        });
      }}
    >
      {compact ? null : (
        <>
          <p className="text-[10px] uppercase tracking-[0.28em] text-signal">
            from people who use Held
          </p>
          <p className="mt-2 text-sm font-medium text-paper">
            {editing ? "Edit your review." : "Your date was held. How did it go?"}
          </p>
        </>
      )}
      <label className="block text-sm font-medium text-paper">
        Your review
        <textarea
          name="body"
          maxLength={REVIEW_BODY_MAX}
          rows={4}
          value={body}
          onChange={(event) => setBody(event.target.value.slice(0, REVIEW_BODY_MAX))}
          placeholder="The date stayed booked."
          className={`${field} min-h-24 resize-y py-3 ${
            showBodyWarn
              ? "border-line border-b-2 border-b-danger"
              : "border-line"
          }`}
        />
      </label>
      <div className="mt-1 flex items-start justify-between gap-3">
        {showBodyWarn && bodyHint ? (
          <p className="text-sm text-danger" role="alert">
            {bodyHint}
          </p>
        ) : (
          <p className="text-xs text-dim">
            {REVIEW_BODY_MIN}–{REVIEW_BODY_MAX} characters, so it fits the homepage card.
          </p>
        )}
        <p className={`shrink-0 text-xs tabular-nums ${showBodyWarn ? "text-danger" : "text-dim"}`}>
          {length}/{REVIEW_BODY_MAX}
        </p>
      </div>
      <label className="mt-3 block text-sm font-medium text-paper">
        Name
        <input
          name="displayName"
          required
          minLength={2}
          maxLength={80}
          defaultValue={initial?.displayName || displayName}
          placeholder="Chinedu Okafor"
          className={`${field} border-line`}
        />
      </label>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-paper">
          Trade
          <input
            name="trade"
            maxLength={60}
            defaultValue={initial?.trade ?? ""}
            placeholder="Photographer"
            className={`${field} border-line`}
          />
        </label>
        <label className="block text-sm font-medium text-paper">
          City
          <input
            name="city"
            maxLength={60}
            defaultValue={initial?.city ?? ""}
            placeholder="Lagos"
            className={`${field} border-line`}
          />
        </label>
      </div>
      <div className="mt-3">
        <p className="text-sm font-medium text-paper">Stars</p>
        <input type="hidden" name="rating" value={rating} />
        <div className="mt-1.5 flex items-center gap-1" role="radiogroup" aria-label="Star rating">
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
                className="inline-flex size-10 items-center justify-center rounded-full text-signal hover:bg-void"
              >
                <Star size={22} weight={on ? "fill" : "duotone"} />
              </button>
            );
          })}
        </div>
      </div>
      {error ? <p className="mt-3 text-sm text-paper">{error}</p> : null}
      <div className="mt-4 flex flex-col gap-3">
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : editing ? "Save" : "Submit review"}
        </button>
        {allowDismiss ? (
          <button
            type="button"
            disabled={pending}
            className="min-h-12 w-full rounded-full border border-line text-sm text-paper disabled:opacity-40"
            onClick={() => {
              startTransition(async () => {
                if (persistDismiss) await hideReviewPrompt();
                setDone(true);
                onDismissed?.();
              });
            }}
          >
            Maybe later
          </button>
        ) : null}
      </div>
    </form>
  );
}
