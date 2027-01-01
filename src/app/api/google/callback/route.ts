import { patchProfileSecrets } from "@/lib/profile-secrets";
import { NextRequest, NextResponse } from "next/server";
import { exchangeGoogleCode } from "@/lib/google-calendar";
import { cookieDomainForApp, trustedAppOrigin } from "@/lib/origin";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { sessionNeedsMfa } from "@/lib/mfa";
import { createServerSupabase } from "@/lib/supabase/server";

const COOKIE = "held_google_connect";

export async function GET(request: NextRequest) {
  const origin = trustedAppOrigin(request);
  const denied = request.nextUrl.searchParams.get("error");
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const settings = new URL("/dashboard/settings", origin);
  const cookieId = request.cookies.get(COOKIE)?.value ?? "";

  function done(target: URL) {
    const res = NextResponse.redirect(target);
    res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
    const domain = cookieDomainForApp();
    if (domain) {
      res.cookies.set(COOKIE, "", { path: "/", maxAge: 0, domain });
    }
    return res;
  }

  if (denied) {
    settings.searchParams.set("google", denied);
    const reason = request.nextUrl.searchParams.get("error_description");
    if (reason) settings.searchParams.set("reason", reason.slice(0, 180));
    return done(settings);
  }
  if (!code) {
    settings.searchParams.set("google", "missing_code");
    return done(settings);
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const cookieState = cookieId;
  const stateOk = Boolean(state && cookieState && state === cookieState);
  const userIdFromState = stateOk && state ? state.split(".")[0] : "";
  const userId = user?.id || userIdFromState;

  if (user && (await sessionNeedsMfa(supabase))) {
    return NextResponse.redirect(new URL("/login/verify", origin));
  }

  if (!userId || !stateOk || (user?.id && user.id !== userIdFromState)) {
    if (!user?.id) {
      const login = new URL("/login", origin);
      login.searchParams.set("next", "/dashboard/settings");
      return NextResponse.redirect(login);
    }
    settings.searchParams.set("google", "state");
    return done(settings);
  }

  try {
    const refresh = await exchangeGoogleCode(code, origin);
    const db = isServiceRoleConfigured()
      ? createAdminSupabase()
      : supabase;
    const secretWrite = await patchProfileSecrets(userId, {
      google_refresh_token: refresh,
    });
    if (secretWrite.error) throw new Error(secretWrite.error);
    const { error } = await db
      .from("profiles")
      .update({
        google_calendar_id: "primary",
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    if (isServiceRoleConfigured()) {
      try {
        const { backfillUpcomingGoogle } = await import("@/lib/meeting");
        await backfillUpcomingGoogle(db, userId);
      } catch (err) {
        console.error("Google backfill after connect failed", err);
      }
    }
  } catch (err) {
    settings.searchParams.set("google", "token");
    const reason = err instanceof Error ? err.message : "";
    if (reason) settings.searchParams.set("reason", reason.slice(0, 180));
    return done(settings);
  }
  settings.searchParams.set("google", "ok");
  return done(settings);
}
