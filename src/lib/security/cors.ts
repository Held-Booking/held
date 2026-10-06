const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+)(:\d+)?$/i;

function hostnameOf(origin: string) {
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isHeldProductHost(hostname: string) {
  if (!hostname) return false;
  if (hostname === "bookheld.app" || hostname.endsWith(".bookheld.app")) {
    return true;
  }
  if (hostname === "held.app" || hostname.endsWith(".held.app")) {
    return true;
  }
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) {
    try {
      if (new URL(configured).hostname.toLowerCase() === hostname) return true;
    } catch {
      // ignore bad env
    }
  }
  return false;
}

export function isAllowedOrigin(origin: string | null) {
  if (!origin) return true;
  const host = hostnameOf(origin);
  if (!host) return false;
  if (LOCAL_HOST.test(host)) return true;
  if (isHeldProductHost(host)) return true;
  // Preview deploys only. Never treat random vercel.app hosts as prod-trusted.
  if (host.endsWith(".vercel.app") && process.env.VERCEL_ENV === "preview") {
    return true;
  }
  return false;
}

export function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
