import { headers } from "next/headers";
import { checkRateLimit, LIMITS, rateLimitKey } from "@/lib/security/rate-limit";

export async function rateLimitAction(
  prefix: keyof typeof LIMITS,
  suffix = "",
) {
  const list = await headers();
  const key = rateLimitKey(
    {
      headers: {
        get(name: string) {
          return list.get(name);
        },
      },
    } as Request,
    prefix,
    suffix,
  );
  const { limit, windowMs } = LIMITS[prefix];
  const result = checkRateLimit(key, limit, windowMs);
  if (result.ok) return null;
  return `Too many attempts. Wait ${result.retryAfterSec} seconds, then try again.`;
}
