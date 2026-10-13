"use client";

import { CalendarCheck, X } from "@/components/brand/icons";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SocialLinks } from "@/components/brand/SocialLinks";
import { ReviewAsk } from "@/components/dashboard/ReviewAsk";
import { hideReviewPrompt } from "@/app/dashboard/actions";
import { visibleSocials } from "@/lib/constants";

export function ReviewPrompt({
  displayName,
  persistDismiss = true,
}: {
  displayName: string;
  persistDismiss?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const socials = visibleSocials();

  useEffect(() => {
    setHost(document.getElementById("dash-app") ?? document.body);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      if (persistDismiss) void hideReviewPrompt();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, persistDismiss]);

  function dismiss() {
    setOpen(false);
    if (persistDismiss) void hideReviewPrompt();
  }

  if (!open || !host) return null;

  return createPortal(
    <div className="fixed inset-0 z-[80]">
      <button
        type="button"
        className="absolute inset-0 bg-paper/25"
        aria-label="Close"
        onClick={dismiss}
      />
      <div className="relative z-10 flex h-full min-h-0 items-center justify-center p-5 pt-12 sm:p-8 sm:pt-14">
        <div className="relative flex max-h-full w-full max-w-[26rem] flex-col">
          <div className="pointer-events-none absolute left-1/2 top-0 z-20 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-void-2 text-signal">
            <CalendarCheck size={28} weight="regular" />
          </div>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="held-review-title"
            className="relative max-h-full overflow-y-auto rounded-[1.75rem] border border-line bg-void-2 pt-10"
          >
            <button
              type="button"
              onClick={dismiss}
              aria-label="Close"
              className="absolute right-3 top-3 inline-flex size-10 items-center justify-center rounded-full text-dim hover:bg-void hover:text-paper"
            >
              <X size={16} weight="regular" />
            </button>
            <div className="px-5 pb-5 sm:px-6 sm:pb-6">
              <div className="text-center">
                <h2
                  id="held-review-title"
                  className="font-display text-xl leading-snug tracking-tight sm:text-2xl"
                >
                  Your date was held.
                </h2>
                <p className="mt-1.5 text-sm text-dim">How did it go?</p>
              </div>
              <ReviewAsk
                displayName={displayName}
                allowDismiss
                compact
                persistDismiss={persistDismiss}
                onDismissed={() => setOpen(false)}
                onSaved={() => setOpen(false)}
              />
              {socials.length > 0 ? (
                <div className="mt-6 border-t border-line pt-5">
                  <p className="text-center text-sm font-medium text-paper">
                    Follow Held
                  </p>
                  <SocialLinks labeled className="mt-3 justify-center" />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>,
    host,
  );
}
