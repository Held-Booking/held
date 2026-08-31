"use client";

import { useEffect, useRef, useState } from "react";
import {
  googleSignInRedirectTo,
  rememberAuthIntent,
} from "@/lib/auth-origin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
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
  const autoStarted = useRef(false);

  async function start() {
    if (busy) return;
    if (!isSupabaseConfigured()) {
      window.location.assign(next);
      return;
    }
    if (window.location.hostname === "bookheld.app") {
      rememberAuthIntent(next, after);
      const www = new URL(window.location.href);
      www.hostname = "www.bookheld.app";
      www.searchParams.set("google", "1");
      window.location.assign(www.toString());
      return;
    }
    setBusy(true);
    try {
      rememberAuthIntent(next, after);
      try {
        sessionStorage.setItem("held_auth_next", after);
      } catch {
        // Private mode can block storage. The callback still routes by profile.
      }
      const dest = googleSignInRedirectTo();
      const supabase = createBrowserSupabase();
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: dest,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error || !data.url) {
        console.error("Google sign-in did not start", error?.message);
        window.location.assign(`${next}?auth=google`);
        return;
      }
      window.location.assign(data.url);
    } catch (err) {
      console.error("Google sign-in did not start", err);
      window.location.assign(`${next}?auth=google`);
    }
  }

  useEffect(() => {
    if (autoStarted.current) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("google") !== "1") return;
    autoStarted.current = true;
    q.delete("google");
    const clean = `${window.location.pathname}${q.toString() ? `?${q}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", clean);
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start once after apex → www bounce
  }, []);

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
