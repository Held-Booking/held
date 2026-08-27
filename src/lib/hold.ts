export const HOLD_MS = 45 * 60 * 1000;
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
