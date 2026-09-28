"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { signIn, signUp } from "@/app/auth/actions";
import { DEMO_SLUG } from "@/lib/constants";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Atmosphere } from "@/components/fx/Atmosphere";
import { GoogleSignup } from "@/components/marketing/GoogleSignup";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Locale, Messages } from "@/lib/i18n";

type Mode = "login" | "signup";

export function AuthForm({
  mode,
  lang = "en",
  nav,
  copy,
}: {
  mode: Mode;
  lang?: Locale;
  nav?: Messages["nav"];
  copy?: Messages["auth"];
}) {
  const [error, setError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<
    "google" | "confirm" | "link" | null
  >(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  const ready = isSupabaseConfigured();
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("auth");
    if (q === "google" || q === "confirm" || q === "link") setAuthNotice(q);
  }, []);
  const title =
    mode === "signup"
      ? (copy?.getPage ?? "Get your booking page")
      : (copy?.welcome ?? "Welcome back");
  const body =
    mode === "signup"
      ? (copy?.getBody ?? "One link. Clients pay a deposit to hold the date.")
      : (copy?.wait ?? "Your dates are waiting.");
  const action =
    mode === "signup" ? (copy?.create ?? "Create page") : (copy?.logIn ?? "Log in");
  const alt =
    mode === "signup"
      ? (copy?.havePage ?? "Already have a page? Log in")
      : (copy?.newHere ?? "New here? Get your booking page");
  const altHref = mode === "signup" ? "/login" : "/signup";

  return (
    <main className="relative flex min-h-dvh flex-1 flex-col items-center px-4 pb-16 held-below-nav sm:px-6">
      <Atmosphere />
      <SiteHeader lang={lang} labels={nav} />
      <div className="relative z-10 w-full max-w-md text-center lg:text-start">
        <div className="held-card overflow-hidden rounded-[1.75rem] p-6 text-center sm:rounded-[2rem] sm:p-8 lg:text-start">
          <p className="md:hidden">
            <BrandWordmark className="text-[1.15rem]" />
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl">{title}</h1>
          <p className="mt-3 text-sm text-dim sm:text-base">{body}</p>

          {!ready ? (
            <p className="mt-6 rounded-xl border border-line bg-void px-4 py-3 text-sm text-dim">
              Accounts need a free Supabase project. Add the two public keys to
              .env.local, run the SQL in supabase/migrations, then restart the
              app.
            </p>
          ) : null}

          {confirm ? (
            <p className="mt-6 rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm text-paper">
              Check your email and confirm. Then log in.
            </p>
          ) : null}

          {authNotice === "google" ? (
            <p className="mt-6 rounded-xl border border-line bg-void px-4 py-3 text-sm text-paper">
              {copy?.googleFail ??
                "Google did not finish. Use email and a password, or try Google again."}
            </p>
          ) : null}

          {authNotice === "confirm" ? (
            <p className="mt-6 rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm text-paper">
              {copy?.confirmLinkFail ??
                "Your email is ready. That confirmation link already finished or expired. Log in with the email and password you used to sign up."}
            </p>
          ) : null}

          {authNotice === "link" ? (
            <p className="mt-6 rounded-xl border border-line bg-void px-4 py-3 text-sm text-paper">
              {copy?.authLinkFail ??
                "That sign-in link did not finish. Log in with your email and password."}
            </p>
          ) : null}

          {error ? (
            <p className="mt-6 rounded-xl border border-line bg-void px-4 py-3 text-sm text-paper">
              {error}
            </p>
          ) : null}

          {ready ? (
            <div className="mt-6">
              <GoogleSignup
                label={copy?.google ?? "Continue with Google"}
                next={mode === "login" ? "/login" : "/signup"}
                after={mode === "login" ? "/dashboard" : "/onboarding"}
                className="h-12 min-h-12 w-full rounded-full sm:h-12 sm:min-h-12 sm:rounded-full"
              />
              <p className="mt-4 text-center text-[11px] font-medium uppercase tracking-[0.18em] text-dim">
                {copy?.or ?? "or"}
              </p>
            </div>
          ) : null}

          <form
            className="mt-4 space-y-4 text-start sm:mt-6"
            action={(formData) => {
              setError(null);
              startTransition(async () => {
                const run = mode === "signup" ? signUp : signIn;
                const result = await run(formData);
                if (result?.confirm) setConfirm(true);
                if (result?.error) setError(result.error);
              });
            }}
          >
            <label className="block text-sm text-dim">
              {copy?.email ?? "Email"}
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@email.com"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper placeholder:text-dim/60"
              />
            </label>
            <label className="block text-sm text-dim">
              {copy?.password ?? "Password"}
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                placeholder={copy?.chars ?? "8 characters or more"}
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper placeholder:text-dim/60"
              />
            </label>
            {mode === "login" ? (
              <Link
                href="/forgot-password"
                className="block text-sm text-dim hover:text-signal"
              >
                {copy?.forgot ?? "Forgot your password?"}
              </Link>
            ) : null}
            <button
              type="submit"
              disabled={pending || !ready}
              className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {pending ? (copy?.holdOn ?? "Hold on...") : action}
            </button>
            {mode === "signup" ? (
              <p className="text-center text-xs text-dim">
                {copy?.agree ?? "By creating a page you agree to"}{" "}
                <Link href="/terms" className="text-signal">
                  {copy?.terms ?? "Terms"}
                </Link>{" "}
                {copy?.and ?? "and"}{" "}
                <Link href="/privacy" className="text-signal">
                  {copy?.privacy ?? "Privacy"}
                </Link>
                .
              </p>
            ) : null}
          </form>

          <Link
            href={altHref}
            className="mt-5 block text-center text-sm text-dim hover:text-signal"
          >
            {alt}
          </Link>
          <ButtonLink
            href={`/book/${DEMO_SLUG}`}
            variant="ghost"
            className="mt-4 w-full"
          >
            {copy?.tryDemo ?? "See a live example"}
          </ButtonLink>
          <nav className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-xs text-dim md:pb-0">
            <Link href="/pricing" className="hover:text-signal">
              {nav?.pricing ?? "Pricing"}
            </Link>
            <Link href="/terms" className="hover:text-signal">
              {copy?.terms ?? "Terms"}
            </Link>
            <Link href="/privacy" className="hover:text-signal">
              {copy?.privacy ?? "Privacy"}
            </Link>
            <LanguageSwitcher current={lang} />
          </nav>
        </div>
      </div>
    </main>
  );
}
