import type { PaymentProvider } from "@/lib/gateways";
import {
  assertStoredPaymentAmount,
  isPaymentIdentityMismatch,
  PAYMENT_IDENTITY_ERROR,
} from "@/lib/orphan-payment";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const PLAN_PAYMENT_RECORD_ERROR = "Could not record the plan payment.";

export type HeldPlanPaymentRow = {
  provider: string;
  provider_reference: string;
  amount_cents: number;
  vendor_id: string | null;
  plan_interval: string | null;
  plan_tier: string | null;
  intended_expires_at: string | null;
  outcome: string;
  reconciliation_status: string;
  metadata: Record<string, unknown> | null;
};

function recordError(message: string | null | undefined) {
  return isPaymentIdentityMismatch(message)
    ? PAYMENT_IDENTITY_ERROR
    : PLAN_PAYMENT_RECORD_ERROR;
}

export async function loadHeldPlanPayment(
  admin: ReturnType<typeof createAdminSupabase>,
  reference: string,
) {
  const { data, error } = await admin
    .from("held_plan_payments")
    .select(
      "provider, provider_reference, amount_cents, vendor_id, plan_interval, plan_tier, intended_expires_at, outcome, reconciliation_status, metadata",
    )
    .eq("provider_reference", reference)
    .maybeSingle();
  if (error) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }
  return { ok: true as const, row: (data as HeldPlanPaymentRow | null) ?? null };
}

export async function assertPlanReferenceAvailable(
  admin: ReturnType<typeof createAdminSupabase>,
  reference: string,
) {
  const payment = await admin
    .from("payments")
    .select("stripe_id")
    .eq("stripe_id", reference)
    .maybeSingle();
  if (payment.error) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }
  if (payment.data) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_IDENTITY_ERROR,
    };
  }

  const orphan = await admin
    .from("orphan_payments")
    .select("provider_reference")
    .eq("provider_reference", reference)
    .maybeSingle();
  if (orphan.error) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }
  if (orphan.data) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_IDENTITY_ERROR,
    };
  }
  return { ok: true as const };
}

export async function recordHeldPlanPayment(input: {
  provider: PaymentProvider;
  reference: string;
  amountCents: number;
  vendorId?: string | null;
  interval?: string | null;
  tier?: string | null;
  intendedExpiresAt?: string | null;
  outcome: "pending" | "unresolved";
  metadata?: Record<string, unknown> | null;
}) {
  const reference = String(input.reference ?? "").trim();
  if (!reference) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }

  const admin = createAdminSupabase();
  const available = await assertPlanReferenceAvailable(admin, reference);
  if (!available.ok) return available;

  const amountCheck = await assertStoredPaymentAmount(
    admin,
    reference,
    input.amountCents,
  );
  if (!amountCheck.ok) return amountCheck;

  const written = await admin.rpc("record_held_plan_payment", {
    p_provider: input.provider,
    p_reference: reference,
    p_amount_cents: input.amountCents,
    p_vendor_id: input.vendorId || null,
    p_interval: input.interval || null,
    p_tier: input.tier || null,
    p_intended_expires_at: input.intendedExpiresAt || null,
    p_outcome: input.outcome,
    p_metadata: input.metadata ?? null,
  });
  if (written.error) {
    return {
      ok: false as const,
      retryable: true as const,
      error: recordError(written.error.message),
    };
  }

  const recorded = String(written.data ?? "");
  if (!recorded.includes(":")) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }

  const loaded = await loadHeldPlanPayment(admin, reference);
  if (!loaded.ok) return loaded;
  if (!loaded.row) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }
  return { ok: true as const, row: loaded.row };
}

export async function markHeldPlanPaymentActivated(input: {
  reference: string;
  vendorId: string;
  amountCents: number;
}) {
  const admin = createAdminSupabase();
  const marked = await admin.rpc("mark_held_plan_payment_activated", {
    p_reference: input.reference,
    p_vendor_id: input.vendorId,
    p_amount_cents: input.amountCents,
  });
  if (marked.error) {
    return {
      ok: false as const,
      retryable: true as const,
      error: recordError(marked.error.message),
    };
  }

  const loaded = await loadHeldPlanPayment(admin, input.reference);
  if (!loaded.ok) return loaded;
  if (
    !loaded.row ||
    loaded.row.outcome !== "activated" ||
    loaded.row.reconciliation_status !== "resolved" ||
    loaded.row.vendor_id !== input.vendorId ||
    loaded.row.amount_cents !== input.amountCents
  ) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }
  return { ok: true as const, row: loaded.row };
}
