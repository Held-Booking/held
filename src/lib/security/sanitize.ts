const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strip null bytes and control characters from user text. */
export function sanitizePlainText(value: unknown, maxLen: number) {
  const text = String(value ?? "")
    .replace(CONTROL, "")
    .trim();
  if (!text) return "";
  return text.length > maxLen ? text.slice(0, maxLen) : text;
}

export function sanitizeEmail(value: unknown) {
  const email = sanitizePlainText(value, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "";
  return email;
}

export function sanitizeSlug(value: unknown) {
  return sanitizePlainText(value, 64).toLowerCase();
}

export function sanitizeUuid(value: unknown) {
  const id = sanitizePlainText(value, 36);
  return /^[0-9a-f-]{36}$/i.test(id) ? id : "";
}

/** Escape wildcards for Supabase `.ilike()` filters. */
export function escapeIlike(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}
