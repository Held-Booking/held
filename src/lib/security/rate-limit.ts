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

/** In-memory limiter (single instance). Prefer checkRateLimitAsync on Vercel. */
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

/**
 * Prefer Upstash Redis when configured so limits hold across Vercel instances.
 * Falls back to in-memory otherwise.
 */
export async function checkRateLimitAsync(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    if (
      process.env.NODE_ENV === "production" &&
      process.env.VERCEL_ENV === "production" &&
      !(globalThis as { __heldUpstashWarned?: boolean }).__heldUpstashWarned
    ) {
      (globalThis as { __heldUpstashWarned?: boolean }).__heldUpstashWarned = true;
      console.warn(
        JSON.stringify({
          kind: "held.security",
          event: "rate_limit_memory_fallback",
          at: new Date().toISOString(),
          message:
            "UPSTASH_REDIS_REST_URL/TOKEN missing in production; limits are per-instance only. Set both Upstash vars on Vercel.",
        }),
      );
    }
    return checkRateLimit(key, limit, windowMs);
  }

  try {
    const redisKey = `held:rl:${key}`;
    const incr = await fetch(`${url}/incr/${encodeURIComponent(redisKey)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!incr.ok) return checkRateLimit(key, limit, windowMs);
    const body = (await incr.json()) as { result?: number };
    const count = Number(body.result ?? 0);
    if (count === 1) {
      const seconds = Math.max(1, Math.ceil(windowMs / 1000));
      await fetch(
        `${url}/expire/${encodeURIComponent(redisKey)}/${seconds}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      );
    }
    if (count > limit) {
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)) };
    }
    return { ok: true };
  } catch {
    return checkRateLimit(key, limit, windowMs);
  }
}

export const LIMITS = {
  apiPublic: { limit: 60, windowMs: 60_000 },
  signIn: { limit: 15, windowMs: 15 * 60_000 },
  signUp: { limit: 10, windowMs: 60 * 60_000 },
  passwordReset: { limit: 5, windowMs: 60 * 60_000 },
  mfaVerify: { limit: 10, windowMs: 15 * 60_000 },
  holdExtend: { limit: 8, windowMs: 60 * 60_000 },
  checkout: { limit: 20, windowMs: 15 * 60_000 },
  manage: { limit: 20, windowMs: 15 * 60_000 },
} as const;
