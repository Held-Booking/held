/** Why a booking left pending or confirmed. Status alone is not enough to recover it. */
export const CANCELLATION_REASONS = [
  "hold_expired",
  "checkout_expired",
  "hold_released",
  "checkout_failed",
  "customer",
  "vendor",
  "series",
  "admin",
] as const;

export type CancellationReason = (typeof CANCELLATION_REASONS)[number];

const RECOVERABLE_REASONS = new Set<string>(["hold_expired", "checkout_expired"]);

const INTENTIONAL_REASONS = new Set<string>([
  "hold_released",
  "checkout_failed",
  "customer",
  "vendor",
  "series",
  "admin",
]);

export function isRecoverableCancellation(
  reason: string | null | undefined,
) {
  return RECOVERABLE_REASONS.has(String(reason ?? "").trim());
}

export function isIntentionalCancellation(
  reason: string | null | undefined,
) {
  return INTENTIONAL_REASONS.has(String(reason ?? "").trim());
}

/** Cancelled rows may be recovered only when the hold expired before allocation. */
export function cancelledBookingMayRecover(input: {
  status: string;
  cancellationReason?: string | null;
}) {
  return (
    input.status === "cancelled" &&
    isRecoverableCancellation(input.cancellationReason)
  );
}

export function cancelledBookingIsClosed(input: {
  status: string;
  cancellationReason?: string | null;
}) {
  if (input.status !== "cancelled") return false;
  return !isRecoverableCancellation(input.cancellationReason);
}
