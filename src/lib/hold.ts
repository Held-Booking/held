export const HOLD_MS = 45 * 60 * 1000;
/** Original hold plus one extend — cannot push past this from created_at. */
export const HOLD_MAX_MS = 90 * 60 * 1000;
export const HOLD_EXTEND_SHOW_MS = 5 * 60 * 1000;

export function holdUntilIso(from = Date.now()) {
  return new Date(from + HOLD_MS).toISOString();
}

export function holdDeadline(holdUntil?: string | null, createdAt?: string | null) {
  if (holdUntil) {
    const at = new Date(holdUntil).getTime();
    if (!Number.isNaN(at)) return at;
  }
  if (createdAt) {
    const at = new Date(createdAt).getTime();
    if (!Number.isNaN(at)) return at + HOLD_MS;
  }
  return 0;
}

export function holdIsLive(holdUntil?: string | null, createdAt?: string | null) {
  return holdDeadline(holdUntil, createdAt) > Date.now();
}

/** Next hold end, capped at created_at + HOLD_MAX_MS. Null if already at the cap. */
export function nextHoldUntilIso(createdAt: string, from = Date.now()) {
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) return holdUntilIso(from);
  const maxAt = created + HOLD_MAX_MS;
  const next = Math.min(from + HOLD_MS, maxAt);
  if (next <= Date.now() + 5_000) return null;
  return new Date(next).toISOString();
}
