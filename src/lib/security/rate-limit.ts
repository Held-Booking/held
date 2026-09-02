import type { NextRequest } from "next/server";

type Bucket = { count: number; resetAt: number };

const store = new Map<string, Bucket>();

const MAX_KEYS = 20_000;

function prune(now: number) {
  if (store.size <= MAX_KEYS) return;
  for (const [key, bucket] of store) {
    if (now > bucket.resetAt) store.delete(key);
    if (store.size <= MAX_KEYS * 0.8) break;
  }
}

export function clientIp(request: NextRequest | Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function rateLimitKey(
  request: NextRequest | Request,
  prefix: string,
  suffix = "",
) {
  const ip = clientIp(request);
  return suffix ? `${prefix}:${ip}:${suffix}` : `${prefix}:${ip}`;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  prune(now);
  let bucket = store.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    store.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { ok: true };
}

export const LIMITS = {
  apiPublic: { limit: 60, windowMs: 60_000 },
  signIn: { limit: 15, windowMs: 15 * 60_000 },
  signUp: { limit: 10, windowMs: 60 * 60_000 },
  passwordReset: { limit: 5, windowMs: 60 * 60_000 },
} as const;
