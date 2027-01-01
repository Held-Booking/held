import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookieDomainForApp, trustedAppOrigin } from "@/lib/origin";
import { isZoomConfigured } from "@/lib/supabase/config";
import { sessionNeedsMfa } from "@/lib/mfa";
import { createServerSupabase } from "@/lib/supabase/server";
import { zoomConnectUrl } from "@/lib/zoom";

const COOKIE = "held_zoom_connect";

export async function GET(request: NextRequest) {
  const origin = trustedAppOrigin(request);
  const settings = new URL("/dashboard/settings", origin);
  if (!isZoomConfigured()) {
    settings.searchParams.set("zoom", "not_configured");
    return NextResponse.redirect(settings);
  }
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const login = new URL("/login", origin);
    login.searchParams.set("next", "/dashboard/settings");
    return NextResponse.redirect(login);
  }
  if (await sessionNeedsMfa(supabase)) {
    return NextResponse.redirect(new URL("/login/verify", origin));
  }
  const nonce = randomBytes(24).toString("hex");
  const state = `${user.id}.${nonce}`;
  const url = zoomConnectUrl(state, origin);
  if (!url) {
    settings.searchParams.set("zoom", "not_configured");
    return NextResponse.redirect(settings);
  }
  const res = NextResponse.redirect(url);
  const domain = cookieDomainForApp();
  res.cookies.set(COOKIE, state, {
    httpOnly: true,
    secure: origin.startsWith("https"),
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
    ...(domain ? { domain } : {}),
  });
  return res;
}
