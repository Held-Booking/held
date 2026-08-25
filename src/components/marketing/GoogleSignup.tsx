"use client";

import { useState } from "react";
import { googleSignInRedirectTo } from "@/lib/auth-origin";
import { isSupabaseConfigured, supabaseGoogleCallbackUri } from "@/lib/supabase/config";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function GoogleSignup({
  label,
  className,
  next = "/signup",
  after = "/onboarding",
}: {
  label: string;
  className?: string;
  next?: "/signup" | "/login";
  after?: "/onboarding" | "/dashboard";
}) {
  const [busy, setBusy] = useState(false);

  async function start() {
    if (busy) return;
    if (!isSupabaseConfigured()) {
      window.location.assign(next);
      return;
    }
    setBusy(true);
    try {
      const supabase = createBrowserSupabase();
      try {
        sessionStorage.setItem("held_auth_next", after);
      } catch {
        // Private mode can block storage. The callback still routes by profile.
      }
      const dest = googleSignInRedirectTo();
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: dest,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error || !data.url) {
        window.location.assign(`${next}?auth=google&why=oauth`);
        return;
      }
      window.location.assign(data.url);
    } catch {
      window.location.assign(`${next}?auth=google&why=oauth`);
    }
  }

  return (
    <button
      type="button"
      onClick={start}
      disabled={busy}
      className={cn(
        "inline-flex h-12 min-h-12 items-center justify-center gap-2.5 rounded-[16px] bg-paper px-4 text-sm font-medium text-void hover:opacity-95 disabled:opacity-70 sm:h-[50px] sm:min-h-[50px] sm:gap-3 sm:rounded-[20px] sm:px-5 sm:text-[16px]",
        className,
      )}
    >
      <GoogleMark />
      {label}
    </button>
  );
}

export function GoogleAuthHint({ copy }: { copy: string }) {
  const googleCloud = supabaseGoogleCallbackUri();
  return (
    <p className="rounded-xl border border-line bg-void px-4 py-3 text-sm text-paper">
      {copy}
      {googleCloud ? (
        <span className="mt-2 block text-[11px] text-dim">
          Google Cloud Authorized redirect URI
          <span className="mt-1 block break-all font-mono">{googleCloud}</span>
        </span>
      ) : null}
      <span className="mt-2 block text-[11px] text-dim">
        Supabase Authentication → URL Configuration → Redirect URLs
        <span className="mt-1 block break-all font-mono">
          https://www.bookheld.app/auth/callback
        </span>
        <span className="mt-1 block break-all font-mono">
          http://localhost:3000/auth/callback
        </span>
      </span>
    </p>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.4c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.7Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.5 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1C3.4 21.4 7.4 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.4 14.4c-.2-.7-.4-1.4-.4-2.4s.1-1.7.4-2.4V6.5H1.4C.5 8.3 0 10.1 0 12s.5 3.7 1.4 5.5l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.1 15.2 0 12 0 7.4 0 3.4 2.6 1.4 6.5l4 3.1C6.3 6.8 8.9 4.8 12 4.8Z"
      />
    </svg>
  );
}
