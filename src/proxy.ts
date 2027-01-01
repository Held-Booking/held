import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseCookieOptions } from "@/lib/auth-origin";
import { isAllowedOrigin } from "@/lib/security/cors";
import { applySecurityHeaders } from "@/lib/security/headers";
import { securityLog } from "@/lib/security/log";
import {
  checkRateLimitAsync,
  clientIp,
  LIMITS,
} from "@/lib/security/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/config";

function hasAuthCookie(request: NextRequest) {
  return request.cookies
    .getAll()
    .some(
      (cookie) =>
        cookie.name.startsWith("sb-") && cookie.name.includes("auth-token"),
    );
}

function httpsRedirect(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") return null;
  const host = request.headers.get("host") ?? "";
  if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) {
    return null;
  }
  const proto = request.headers.get("x-forwarded-proto");
  if (proto === "http") {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    return NextResponse.redirect(url, 308);
  }
  return null;
}

async function apiRateLimit(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!path.startsWith("/api/")) return null;
  if (path.startsWith("/api/webhooks/")) return null;
  if (path.startsWith("/api/cron/")) return null;

  const origin = request.headers.get("origin");
  if (origin && !isAllowedOrigin(origin)) {
    securityLog("cors_blocked", { path, origin }, "warn");
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const ip = clientIp(request);
  const manage =
    path === "/api/booking/manage" || path === "/api/booking/next";
  const bucket = manage ? LIMITS.manage : LIMITS.apiPublic;
  const result = await checkRateLimitAsync(
    manage ? `manage:${ip}` : `api:${ip}:${path}`,
    bucket.limit,
    bucket.windowMs,
  );
  if (result.ok) return null;
  securityLog("api_rate_limited", { path, ip }, "warn");
  return NextResponse.json(
    { error: "Too many requests. Try again shortly." },
    {
      status: 429,
      headers: { "Retry-After": String(result.retryAfterSec) },
    },
  );
}

async function refreshSupabaseSession(
  request: NextRequest,
  response: NextResponse,
) {
  if (!isSupabaseConfigured()) return response;

  const host =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    "";
  const cookieOptions = supabaseCookieOptions(host);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, { ...cookieOptions, ...options });
          });
        },
      },
    },
  );

  await supabase.auth.getUser();
  return response;
}

export async function proxy(request: NextRequest) {
  const forcedHttps = httpsRedirect(request);
  const path = request.nextUrl.pathname;

  if (forcedHttps) return applySecurityHeaders(forcedHttps, path);

  const limited = await apiRateLimit(request);
  if (limited) return applySecurityHeaders(limited, path);

  if (request.method !== "GET" || request.headers.has("next-action")) {
    const pass = NextResponse.next();
    return applySecurityHeaders(await refreshSupabaseSession(request, pass), path);
  }

  const gated = path.startsWith("/dashboard") || path === "/onboarding";
  if (gated && !hasAuthCookie(request)) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path);
    return applySecurityHeaders(NextResponse.redirect(login), path);
  }

  // Session refresh only on gated routes. Public pages stay fast even when
  // a vendor cookie is present (previewing /book, marketing, etc.).
  const pass = NextResponse.next();
  if (!gated || !hasAuthCookie(request)) {
    return applySecurityHeaders(pass, path);
  }
  return applySecurityHeaders(await refreshSupabaseSession(request, pass), path);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/onboarding",
    "/api/:path*",
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webmanifest)$).*)",
  ],
};
