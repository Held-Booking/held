import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseCookieOptions } from "@/lib/auth-origin";
import { trustedAppOrigin } from "@/lib/origin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const OTP_TYPES = new Set<string>([
  "recovery",
  "signup",
  "invite",
  "magiclink",
  "email",
  "email_change",
]);

const EMAIL_TYPES = new Set<string>([
  "signup",
  "invite",
  "magiclink",
  "email",
  "email_change",
]);

function safeNext(value: string | null, fallback: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}

function nextForType(type: string | null, requested: string | null, fallback: string) {
  if (type === "recovery") return "/auth/update-password";
  return safeNext(requested, fallback);
}

function looksLikeEmailAuthError(error: string, errorCode: string | null) {
  const blob = `${error} ${errorCode ?? ""}`.toLowerCase();
  return (
    blob.includes("otp") ||
    blob.includes("email") ||
    blob.includes("confirm") ||
    blob.includes("signup") ||
    blob.includes("token") ||
    blob.includes("expired") ||
    blob.includes("flow_state")
  );
}

export async function finishAuthCallback(
  request: Request,
  fallbackNext = "/onboarding",
) {
  const url = new URL(request.url);
  const origin = trustedAppOrigin({
    headers: request.headers,
    nextUrl: { origin: url.origin },
  });
  const host = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim();
  const cookieOptions = supabaseCookieOptions(host);
  const cookieStore = await cookies();
  const pending: { name: string; value: string; options?: CookieOptions }[] = [];

  function applyCookies(response: NextResponse) {
    for (const cookie of pending) {
      response.cookies.set(cookie.name, cookie.value, {
        ...cookieOptions,
        ...cookie.options,
      });
    }
    return response;
  }

  function fail(path: string) {
    return applyCookies(NextResponse.redirect(`${origin}${path}`));
  }

  /** GoogleSignup alone sets held_auth_from before OAuth. */
  const googleIntent = Boolean(cookieStore.get("held_auth_from")?.value);

  function authPage(kind: "google" | "confirm" | "link") {
    const from = cookieStore.get("held_auth_from")?.value ?? "";
    const page = from === "/signup" || from === "signup" ? "/signup" : "/login";
    return `${page}?auth=${kind}`;
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions,
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            pending.push({ name, value, options });
            try {
              cookieStore.set(name, value, { ...cookieOptions, ...options });
            } catch {
              // Copied onto the redirect response below.
            }
          });
        },
      },
    },
  );

  const oauthError = url.searchParams.get("error");
  const errorCode = url.searchParams.get("error_code");
  if (oauthError || errorCode) {
    const detail = `${oauthError ?? ""} ${errorCode ?? ""}`.trim();
    if (googleIntent && !looksLikeEmailAuthError(oauthError ?? "", errorCode)) {
      console.error("Google sign-in returned", detail);
      return fail(authPage("google"));
    }
    console.error("Email auth link returned", detail);
    return fail(authPage("confirm"));
  }

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const requested =
    url.searchParams.get("next") ??
    cookieStore.get("held_auth_next")?.value ??
    null;
  const next = nextForType(type, requested, fallbackNext);

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Auth code exchange failed", error.message);
      if (type === "recovery" || next === "/auth/update-password") {
        return fail("/forgot-password");
      }
      if (type && EMAIL_TYPES.has(type)) {
        return fail(authPage("confirm"));
      }
      if (googleIntent) {
        return fail(authPage("google"));
      }
      // Email confirm PKCE often has code without type.
      return fail(authPage("confirm"));
    }
  } else if (tokenHash && type && OTP_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    if (error) {
      const dest =
        type === "recovery" ? "/forgot-password" : authPage("confirm");
      return fail(dest);
    }
  } else {
    if (type === "recovery") return fail("/forgot-password");
    return fail(googleIntent ? authPage("google") : authPage("link"));
  }

  if (type === "recovery" || next === "/auth/update-password") {
    return applyCookies(NextResponse.redirect(`${origin}/auth/update-password`));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail(googleIntent ? authPage("google") : authPage("confirm"));
  }

  try {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      return applyCookies(NextResponse.redirect(`${origin}/login/verify`));
    }
  } catch {
    // Login continues if authenticator check is off.
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("slug")
    .eq("id", user.id)
    .maybeSingle();

  const dest = profile?.slug
    ? next.startsWith("/dashboard")
      ? next
      : "/dashboard"
    : "/onboarding";
  const response = applyCookies(NextResponse.redirect(`${origin}${dest}`));
  response.cookies.set("held_auth_from", "", { ...cookieOptions, maxAge: 0 });
  response.cookies.set("held_auth_next", "", { ...cookieOptions, maxAge: 0 });
  return response;
}
