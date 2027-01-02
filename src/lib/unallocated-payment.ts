export const FULFILLMENT_STATUSES = [
  "allocated",
  "unallocated",
  "cancelled",
  "refund_pending",
  "refunded",
  "resolved",
] as const;

export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];

export const MISSING_035_ERROR =
  "Payment recording needs supabase/migrations/035_paid_unallocated.sql in the Supabase SQL Editor.";

export const UNALLOCATED_RECORD_ERROR =
  "Could not record the paid but unallocated booking.";

export const TERMINAL_FULFILLMENT_STATUSES = [
  "refund_pending",
  "refunded",
  "resolved",
] as const;

export type TerminalFulfillmentStatus =
  (typeof TERMINAL_FULFILLMENT_STATUSES)[number];

export function isFulfillmentStatus(
  value: string | null | undefined,
): value is FulfillmentStatus {
  return FULFILLMENT_STATUSES.includes(value as FulfillmentStatus);
}

export function isTerminalFulfillmentStatus(
  value: string | null | undefined,
): value is TerminalFulfillmentStatus {
  return TERMINAL_FULFILLMENT_STATUSES.includes(
    value as TerminalFulfillmentStatus,
  );
}

/** A verified payment outcome that has been written to payments.fulfillment_status. */
export function isRecordedFulfillmentStatus(
  value: string | null | undefined,
): value is FulfillmentStatus {
  return isFulfillmentStatus(value);
}

export function webhookMayAcknowledge(result: {
  ok?: boolean;
  retryable?: boolean;
  fulfillmentStatus?: string | null;
  orphanRecorded?: boolean;
  reconciliationStatus?: string | null;
}) {
  if (result.retryable) return false;
  if (result.ok) return true;
  if (
    result.orphanRecorded &&
    Boolean(String(result.reconciliationStatus ?? "").trim())
  ) {
    return true;
  }
  return isRecordedFulfillmentStatus(result.fulfillmentStatus);
}

export function paymentLooksRefunded(input: {
  fulfillmentStatus?: string | null;
  refundReference?: string | null;
  refundedAt?: string | null;
}) {
  return (
    input.fulfillmentStatus === "refunded" &&
    Boolean(String(input.refundReference ?? "").trim()) &&
    Boolean(String(input.refundedAt ?? "").trim())
  );
}

export function missingFulfillmentMarker(message: string | null | undefined) {
  return /fulfillment_status|allocate_paid_bookings|record_unallocated_payment|record_closed_payment|record_orphan_payment|orphan_payments|refund_reference|refunded_at/i.test(
    String(message ?? ""),
  );
}

export function unallocatedPaymentRow(input: {
  bookingId: string;
  reference: string;
  amountCents: number;
  provider: string;
}) {
  return {
    booking_id: input.bookingId,
    stripe_id: input.reference,
    amount_cents: input.amountCents,
    status: "paid",
    provider: input.provider,
    fulfillment_status: "unallocated" as const,
  };
}

export function unallocatedRecordResult(errorMessage: string | null | undefined) {
  if (!errorMessage) return { ok: true as const };
  if (missingFulfillmentMarker(errorMessage)) {
    return {
      ok: false as const,
      retryable: true as const,
      error: MISSING_035_ERROR,
    };
  }
  return {
    ok: false as const,
    retryable: true as const,
    error: UNALLOCATED_RECORD_ERROR,
  };
}

export function refundConfirmationAllowed(input: {
  confirmed: boolean;
  refundReference?: string | null;
  refundedAt?: string | null;
}) {
  return (
    input.confirmed === true &&
    Boolean(String(input.refundReference ?? "").trim()) &&
    Boolean(String(input.refundedAt ?? "").trim())
  );
}
