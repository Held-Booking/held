"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveBookingTerms } from "@/app/dashboard/actions";
import {
  BOOKING_TERMS_OPTIONS,
  parseBookingTerms,
  type BookingTerms,
} from "@/lib/terms";
import { cn } from "@/lib/utils";

export function TermsSettings({ bookingTerms }: { bookingTerms: string }) {
  const router = useRouter();
  const [value, setValue] = useState<BookingTerms>(parseBookingTerms(bookingTerms));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function pick(next: BookingTerms) {
    if (pending || next === value) return;
    setError(null);
    setSaved(false);
    setValue(next);
    const formData = new FormData();
    formData.set("bookingTerms", next);
    startTransition(async () => {
      const result = await saveBookingTerms(formData);
      if (result?.error) {
        setError(result.error);
        setValue(parseBookingTerms(bookingTerms));
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <div className="mt-8 space-y-4 rounded-2xl border border-line bg-void-2 p-4 text-start">
      <h2 className="font-display text-xl lg:text-2xl">Your language</h2>
      <p className="text-sm text-dim">
        How Held labels packages and bookings on your dashboard and booking page.
        Tap one to apply.
      </p>
      {error ? (
        <p className="rounded-xl border border-line bg-void px-4 py-3 text-sm">{error}</p>
      ) : null}
      {saved ? (
        <p className="rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm">
          Saved. The sidebar updates on your next navigation.
        </p>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {BOOKING_TERMS_OPTIONS.map((item) => {
          const on = value === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={pending}
              onClick={() => pick(item.id)}
              className={cn(
                "rounded-2xl border px-4 py-3 text-start transition disabled:opacity-50",
                on ? "border-signal bg-signal/10" : "border-line bg-void hover:border-signal/30",
              )}
            >
              <span className="block text-sm font-medium text-paper">{item.label}</span>
              <span className="mt-0.5 block text-xs text-dim">{item.hint}</span>
            </button>
          );
        })}
      </div>
      {pending ? <p className="text-sm text-dim">Saving...</p> : null}
    </div>
  );
}
