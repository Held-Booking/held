import { NextRequest, NextResponse } from "next/server";
import { cookieDomainForApp, originFromRequest } from "@/lib/origin";
import { isZoomConfigured } from "@/lib/supabase/config";
import { createServerSupabase } from "@/lib/supabase/server";
import { zoomConnectUrl } from "@/lib/zoom";

const COOKIE = "held_zoom_connect";

export async function GET(request: NextRequest) {
  const origin = originFromRequest(request);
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
  const url = zoomConnectUrl(user.id, origin);
  if (!url) {
    settings.searchParams.set("zoom", "not_configured");
    return NextResponse.redirect(settings);
  }
  const res = NextResponse.redirect(url);
  const domain = cookieDomainForApp();
  res.cookies.set(COOKIE, user.id, {
    httpOnly: true,
    secure: origin.startsWith("https"),
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
    ...(domain ? { domain } : {}),
  });
  return res;
}
