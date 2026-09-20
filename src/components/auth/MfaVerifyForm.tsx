"use client";

import { useState, useTransition } from "react";
import { verifyMfaLogin, verifyMfaRecovery } from "@/app/auth/mfa-actions";
import { Atmosphere } from "@/components/fx/Atmosphere";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import type { Locale, Messages } from "@/lib/i18n";

export function MfaVerifyForm({
  lang = "en",
  nav,
}: {
  lang?: Locale;
  nav?: Messages["nav"];
}) {
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [pending, startTransition] = useTransition();
  const field =
    "mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper placeholder:text-dim/60";

  return (
    <main className="relative flex min-h-dvh flex-1 flex-col items-center px-4 pb-16 held-below-nav sm:px-6">
      <Atmosphere />
      <SiteHeader lang={lang} labels={nav} />
      <div className="relative z-10 w-full max-w-md text-center lg:text-start">
        <div className="held-card overflow-hidden rounded-[1.75rem] p-6 text-center sm:rounded-[2rem] sm:p-8 lg:text-start">
          <p className="md:hidden">
            <BrandWordmark className="text-[1.15rem]" />
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl">
            {recovery ? "Recovery code" : "Enter your code"}
          </h1>
          <p className="mt-3 text-sm text-dim sm:text-base">
            {recovery
              ? "Use one unused recovery code from when you turned the extra lock on."
              : "Open your authenticator app and enter the 6-digit code for Held."}
          </p>
          {error ? (
            <p className="mt-6 rounded-xl border border-line bg-void px-4 py-3 text-sm text-paper">
              {error}
            </p>
          ) : null}
          {recovery ? (
            <form
              className="mt-6 space-y-4 text-start"
              action={(formData) => {
                setError(null);
                startTransition(async () => {
                  const result = await verifyMfaRecovery(formData);
                  if (result?.error) setError(result.error);
                });
              }}
            >
              <label className="block text-sm text-dim">
                Recovery code
                <input
                  name="recovery"
                  required
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="abcd-efgh"
                  className={field}
                />
              </label>
              <button
                type="submit"
                disabled={pending}
                className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
              >
                {pending ? "Checking..." : "Continue"}
              </button>
            </form>
          ) : (
            <form
              className="mt-6 space-y-4 text-start"
              action={(formData) => {
                setError(null);
                startTransition(async () => {
                  const result = await verifyMfaLogin(formData);
                  if (result?.error) setError(result.error);
                });
              }}
            >
              <label className="block text-sm text-dim">
                Authenticator code
                <input
                  name="code"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                  className={field}
                />
              </label>
              <button
                type="submit"
                disabled={pending}
                className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
              >
                {pending ? "Checking..." : "Continue"}
              </button>
            </form>
          )}
          <button
            type="button"
            className="mt-5 text-sm text-dim hover:text-signal"
            onClick={() => {
              setError(null);
              setRecovery((on) => !on);
            }}
          >
            {recovery ? "Use the authenticator code" : "Use a recovery code instead"}
          </button>
        </div>
      </div>
    </main>
  );
}
