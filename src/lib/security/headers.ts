import { NextResponse } from "next/server";

const isProd = process.env.NODE_ENV === "production";

/** Helmet style headers for every HTML and API response. */
export const SECURITY_HEADERS: Record<string, string> = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-DNS-Prefetch-Control": "off",
  "Content-Security-Policy": [
    "default-src 'self'",
    // Next.js still needs inline for hydration; drop unsafe-eval in production.
    isProd
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.paystack.co https://checkout.paystack.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.paystack.com",
  ].join("; "),
};

function needsNoReferrer(path: string) {
  return (
    path === "/me" ||
    path.startsWith("/me/") ||
    /^\/book\/[^/]+\/(success|manage\/|review\/)/.test(path) ||
    path === "/api/booking/manage" ||
    path === "/api/booking/next"
  );
}

export function applySecurityHeaders(response: NextResponse, path?: string) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  if (path && needsNoReferrer(path)) {
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  return response;
}
