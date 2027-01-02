import type { PaymentProvider } from "@/lib/gateways";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const ORPHAN_RECORD_ERROR = "Could not record the orphan payment.";
export const PAYMENT_IDENTITY_ERROR = "Payment identity mismatch.";

export function isPaymentIdentityMismatch(message: string | null | undefined) {
  return /Payment identity mismatch/i.test(String(message ?? ""));
}

export function missingPaymentAmountCheck(message: string | null | undefined) {
  return /assert_payment_amount_identity/i.test(String(message ?? ""));
}

export async function assertStoredPaymentAmount(
  admin: ReturnType<typeof createAdminSupabase>,
  reference: string,
  amountCents: number,
) {
  const checked = await admin.rpc("assert_payment_amount_identity", {
    p_reference: reference,
    p_amount_cents: amountCents,
  });
  if (!checked.error) return { ok: true as const };
  if (missingPaymentAmountCheck(checked.error.message)) {
    return { ok: true as const };
  }
  return {
    ok: false as const,
    retryable: true as const,
    error: isPaymentIdentityMismatch(checked.error.message)
      ? PAYMENT_IDENTITY_ERROR
      : checked.error.message,
  };
}

export async function recordOrphanPayment(input: {
  provider: PaymentProvider;
  reference: string;
  amountCents: number;
  bookingId?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  const reference = String(input.reference ?? "").trim();
  if (!reference) {
    return {
      ok: false as const,
      retryable: true as const,
      error: ORPHAN_RECORD_ERROR,
    };
  }

  const admin = createAdminSupabase();
  const { data: existingPayment } = await admin
    .from("payments")
    .select("stripe_id")
    .eq("stripe_id", reference)
    .maybeSingle();
  if (existingPayment) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_IDENTITY_ERROR,
    };
  }
  const amountCheck = await assertStoredPaymentAmount(
    admin,
    reference,
    input.amountCents,
  );
  if (!amountCheck.ok) return amountCheck;
  const written = await admin.rpc("record_orphan_payment", {
    p_provider: input.provider,
    p_reference: reference,
    p_amount_cents: input.amountCents,
    p_booking_id: input.bookingId || null,
    p_metadata: input.metadata ?? null,
  });
  if (written.error) {
    return {
      ok: false as const,
      retryable: true as const,
      error: isPaymentIdentityMismatch(written.error.message)
        ? PAYMENT_IDENTITY_ERROR
        : ORPHAN_RECORD_ERROR,
    };
  }
  const reconciliationStatus = String(written.data ?? "");
  if (!reconciliationStatus) {
    return {
      ok: false as const,
      retryable: true as const,
      error: ORPHAN_RECORD_ERROR,
    };
  }
  return {
    ok: true as const,
    orphanRecorded: true as const,
    reconciliationStatus,
  };
}
