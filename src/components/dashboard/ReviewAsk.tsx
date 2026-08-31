"use client";

import { Star } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { hideReviewPrompt, saveHeldReview } from "@/app/dashboard/actions";

export type HeldReviewDraft = {
  body: string;
  displayName: string;
  trade: string;
  city: string;
  rating: number;
  publish: boolean;
};

export function ReviewAsk({
  displayName,
  initial,
  allowDismiss = true,
  compact = false,
  onSaved,
  onDismissed,
}: {
  displayName: string;
  initial?: HeldReviewDraft | null;
  allowDismiss?: boolean;
  compact?: boolean;
  onSaved?: () => void;
  onDismissed?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const [rating, setRating] = useState(
    Math.min(5, Math.max(3, Number(initial?.rating ?? 5) || 5)),
  );
  const editing = Boolean(initial?.body);
  const field =
    "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper placeholder:text-dim/60";

  if (done) {
    return (
      <p className="mt-4 text-sm text-dim">
        Saved. If you ticked the box, it can show on bookheld.app after we check it is real.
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
        setError(null);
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
          required
          minLength={8}
          maxLength={280}
          rows={3}
          defaultValue={initial?.body ?? ""}
          placeholder="The date stayed booked."
          className={`${field} min-h-24 py-3`}
        />
      </label>
      <label className="mt-3 block text-sm font-medium text-paper">
        Name
        <input
          name="displayName"
          required
          minLength={2}
          maxLength={80}
          defaultValue={initial?.displayName || displayName}
          placeholder="Chinedu Okafor"
          className={field}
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
            className={field}
          />
        </label>
        <label className="block text-sm font-medium text-paper">
          City
          <input
            name="city"
            maxLength={60}
            defaultValue={initial?.city ?? ""}
            placeholder="Lagos"
            className={field}
          />
        </label>
      </div>
      <div className="mt-3">
        <p className="text-sm font-medium text-paper">Stars</p>
        <input type="hidden" name="rating" value={rating} />
        <div className="mt-1.5 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((value) => {
            const on = value <= rating;
            return (
              <button
                key={value}
                type="button"
                aria-label={`${value} stars`}
                aria-pressed={on}
                onClick={() => setRating(value < 3 ? 3 : value)}
                className="inline-flex size-10 items-center justify-center rounded-full text-signal hover:bg-void"
              >
                <Star size={22} weight={on ? "fill" : "duotone"} />
              </button>
            );
          })}
        </div>
      </div>
      <label className="mt-4 flex min-h-12 items-start gap-3 text-sm text-dim">
        <input
          name="publish"
          type="checkbox"
          value="yes"
          defaultChecked={initial?.publish ?? false}
          className="mt-0.5 h-5 w-5 shrink-0 accent-signal"
        />
        <span>You may feature this review on bookheld.app.</span>
      </label>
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
                await hideReviewPrompt();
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
