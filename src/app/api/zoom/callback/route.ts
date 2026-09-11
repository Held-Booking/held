import { patchProfileSecrets } from "@/lib/profile-secrets";
import { NextRequest, NextResponse } from "next/server";
import { cookieDomainForApp, originFromRequest } from "@/lib/origin";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { createServerSupabase } from "@/lib/supabase/server";
import { exchangeZoomCode } from "@/lib/zoom";

const COOKIE = "held_zoom_connect";

export async function GET(request: NextRequest) {
  const origin = originFromRequest(request);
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
    settings.searchParams.set("zoom", denied);
    const reason = request.nextUrl.searchParams.get("error_description");
    if (reason) settings.searchParams.set("reason", reason.slice(0, 180));
    return done(settings);
  }
  if (!code) {
    settings.searchParams.set("zoom", "missing_code");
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

  if (!userId || !stateOk || (user?.id && user.id !== userIdFromState)) {
    if (!user?.id) {
      const login = new URL("/login", origin);
      login.searchParams.set("next", "/dashboard/settings");
      return NextResponse.redirect(login);
    }
    settings.searchParams.set("zoom", "state");
    return done(settings);
  }

  try {
    const refresh = await exchangeZoomCode(code, origin);
    const db = isServiceRoleConfigured() ? createAdminSupabase() : supabase;
    const secretWrite = await patchProfileSecrets(
      userId,
      { zoom_refresh_token: refresh },
      db,
    );
    if (secretWrite.error) throw new Error(secretWrite.error);
  } catch (err) {
    settings.searchParams.set("zoom", "token");
    const reason = err instanceof Error ? err.message : "";
    if (reason) settings.searchParams.set("reason", reason.slice(0, 180));
    return done(settings);
  }
  settings.searchParams.set("zoom", "ok");
  return done(settings);
}
