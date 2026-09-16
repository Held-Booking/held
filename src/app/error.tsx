"use client";

import Link from "next/link";
import { BrandWordmark } from "@/components/brand/BrandWordmark";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="held-below-nav mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 pb-16 text-center">
      <BrandWordmark className="text-3xl sm:text-4xl" />
      <h1 className="mt-6 font-display text-2xl sm:text-3xl">Something went wrong</h1>
      <p className="mt-3 text-sm leading-relaxed text-dim sm:text-base">
        This page hit a snag. Your booking page may still be open — try refreshing once.
      </p>
      {error.digest ? (
        <p className="mt-2 text-xs text-dim/70">Ref {error.digest}</p>
      ) : null}
      <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={reset}
          className="min-h-12 rounded-full bg-signal px-6 text-sm font-medium text-white"
        >
          Refresh
        </button>
        <Link
          href="/"
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-line px-6 text-sm hover:border-signal hover:text-signal"
        >
          Home
        </Link>
      </div>
    </main>
  );
}
