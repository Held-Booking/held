"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const AUTH_NEXT = "held_auth_next";

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

export default function AuthCallbackPage() {
  const [note, setNote] = useState("Finishing sign-in.");

  useEffect(() => {
    let cancelled = false;

    async function finish() {
      if (!isSupabaseConfigured()) {
        window.location.replace("/login");
        return;
      }

      const url = new URL(window.location.href);
      const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
      const code = url.searchParams.get("code") ?? hash.get("code");
      const tokenHash =
        url.searchParams.get("token_hash") ?? hash.get("token_hash");
      const type = url.searchParams.get("type") ?? hash.get("type");
      const oauthError =
        url.searchParams.get("error") ??
        url.searchParams.get("error_code") ??
        hash.get("error");
      let requested = safeNext(url.searchParams.get("next"));
      try {
        requested = requested ?? safeNext(sessionStorage.getItem(AUTH_NEXT));
        sessionStorage.removeItem(AUTH_NEXT);
      } catch {
        // Private mode can block storage. The profile slug still routes us.
      }
      const recovery = type === "recovery";
      const fail = (why: string) =>
        recovery ? "/forgot-password" : `/login?auth=google&why=${why}`;

      if (oauthError) {
        window.location.replace(fail("oauth"));
        return;
      }

      const supabase = createBrowserSupabase();

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (!session) {
            console.error("Google sign-in exchange failed", error.message);
            window.location.replace(fail("exchange"));
            return;
          }
        }
      } else if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({
          type: type as
            | "recovery"
            | "signup"
            | "invite"
            | "magiclink"
            | "email"
            | "email_change",
          token_hash: tokenHash,
        });
        if (error) {
          window.location.replace(fail("otp"));
          return;
        }
      } else {
        const access = hash.get("access_token");
        const refresh = hash.get("refresh_token");
        if (access && refresh) {
          const { error } = await supabase.auth.setSession({
            access_token: access,
            refresh_token: refresh,
          });
          if (error) {
            window.location.replace(fail("session"));
            return;
          }
        } else {
          window.location.replace(fail("empty"));
          return;
        }
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        window.location.replace(fail("session"));
        return;
      }

      if (recovery) {
        window.location.replace("/auth/update-password");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("slug")
        .eq("id", user.id)
        .maybeSingle();

      if (cancelled) return;
      if (profile?.slug) {
        const dest =
          requested?.startsWith("/dashboard") ? requested : "/dashboard";
        window.location.replace(dest);
        return;
      }
      window.location.replace("/onboarding");
    }

    void finish().catch(() => {
      if (!cancelled) setNote("Sign-in did not finish. Sending you back.");
      window.location.replace("/login?auth=google&why=crash");
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 text-center">
      <p className="text-sm text-dim">{note}</p>
    </main>
  );
}
