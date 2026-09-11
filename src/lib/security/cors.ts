const LOCAL = /^https?:\/\/localhost(:\d+)?$/i;
const HELD = /^https:\/\/(www\.)?bookheld\.app$/i;
const VERCEL_PREVIEW = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;

export function isAllowedOrigin(origin: string | null) {
  if (!origin) return true;
  if (LOCAL.test(origin) || HELD.test(origin)) return true;
  // Preview deploys only — never treat random vercel.app hosts as prod-trusted.
  if (VERCEL_PREVIEW.test(origin) && process.env.VERCEL_ENV === "preview") {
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
