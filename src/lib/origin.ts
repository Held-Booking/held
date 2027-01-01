import { headers } from "next/headers";

/** Apex bookheld.app does not answer. Mail and checkout must use www. */
function withHeldWww(raw: string) {
  try {
    const url = new URL(raw);
    if (url.hostname === "bookheld.app") url.hostname = "www.bookheld.app";
    return url.origin;
  } catch {
    return raw.replace(/\/$/, "");
  }
}

export function originFromHeaders(h: Headers, fallback?: string) {
  const host = (h.get("x-forwarded-host") || h.get("host") || "")
    .split(",")[0]
    .trim();
  if (!host) {
    return withHeldWww(
      fallback?.replace(/\/$/, "") ||
        process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
        "http://localhost:3000",
    );
  }
  const proto = (
    h.get("x-forwarded-proto") ||
    (host.includes("localhost") || host.startsWith("127.") ? "http" : "https")
  )
    .split(",")[0]
    .trim();
  const name = host.split(":")[0];
  if (name === "bookheld.app") {
    return "https://www.bookheld.app";
  }
  return `${proto}://${host}`;
}

export function originFromRequest(request: {
  headers: Headers;
  nextUrl?: { origin: string };
}) {
  return originFromHeaders(request.headers, request.nextUrl?.origin);
}

export function publicAppUrl() {
  return withHeldWww(
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      "https://www.bookheld.app",
  );
}

export function publicHost() {
  try {
    return new URL(publicAppUrl()).hostname;
  } catch {
    return "bookheld.app";
  }
}

export function requestHost(request: { headers: Headers }) {
  return (request.headers.get("x-forwarded-host") || request.headers.get("host") || "")
    .split(",")[0]
    .trim()
    .split(":")[0];
}

export function cookieDomainForApp() {
  const host = publicHost();
  if (host === "bookheld.app" || host.endsWith(".bookheld.app")) {
    return ".bookheld.app";
  }
  return undefined;
}

export async function appOrigin() {
  return trustedAppOrigin({ headers: await headers() });
}

function isTrustedAppHost(hostname: string) {
  if (hostname === "localhost" || hostname.startsWith("127.")) return true;
  if (hostname === "bookheld.app" || hostname.endsWith(".bookheld.app")) {
    return true;
  }
  if (hostname === "held.app" || hostname.endsWith(".held.app")) return true;
  if (hostname.endsWith(".vercel.app") && process.env.VERCEL_ENV === "preview") {
    return true;
  }
  try {
    const configured = process.env.NEXT_PUBLIC_APP_URL;
    if (configured && new URL(configured).hostname === hostname) return true;
  } catch {
    // ignore
  }
  return false;
}

/**
 * Prefer the request host when it is ours; otherwise pin to NEXT_PUBLIC_APP_URL.
 * Use for Paystack callbacks and auth emails so Host-header tricks cannot win.
 */
export function trustedAppOrigin(request?: {
  headers: Headers;
  nextUrl?: { origin: string };
}) {
  const configured = publicAppUrl();
  if (!request) return configured;
  const fromReq = originFromRequest(request);
  try {
    const host = new URL(fromReq).hostname;
    if (isTrustedAppHost(host)) return withHeldWww(fromReq);
  } catch {
    // fall through
  }
  return configured;
}

