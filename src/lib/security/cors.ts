const LOCAL = /^https?:\/\/localhost(:\d+)?$/i;
const HELD =
  /^https:\/\/(www\.)?bookheld\.app$/i;
const VERCEL_PREVIEW = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;

export function isAllowedOrigin(origin: string | null) {
  if (!origin) return true;
  return LOCAL.test(origin) || HELD.test(origin) || VERCEL_PREVIEW.test(origin);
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
