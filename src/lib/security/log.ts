import { createHash } from "node:crypto";

type Level = "info" | "warn" | "error";

/**
 * Structured security events for Vercel/runtime logs.
 * Never pass secrets, tokens, raw passwords, or full card data.
 */
export function securityLog(
  event: string,
  fields: Record<string, string | number | boolean | null | undefined> = {},
  level: Level = "info",
) {
  const payload = {
    kind: "held.security",
    event,
    at: new Date().toISOString(),
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

/** Short non-reversible fingerprint for correlating without storing raw values. */
export function fingerprint(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
}
