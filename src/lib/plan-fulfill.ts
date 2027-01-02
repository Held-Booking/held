import { revalidatePath } from "next/cache";
import { heldEmail } from "@/lib/email";
import { sendMail } from "@/lib/mail";
import { publicAppUrl } from "@/lib/origin";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isResendConfigured } from "@/lib/supabase/config";
import {
  disablePaystackSubscription,
  findPaystackSubscription,
  verifyPaystack,
} from "@/lib/paystack";
import {
  loadProfileSecrets,
  patchProfileSecrets,
} from "@/lib/profile-secrets";
import {
  isPlanInterval,
  isPlanTier,
  planFromAmount,
  planPeriodEnd,
  type PlanInterval,
  type PlanTier,
} from "@/lib/plan";
import type { PaymentProvider } from "@/lib/gateways";
import {
  assertStoredPaymentAmount,
  PAYMENT_IDENTITY_ERROR,
} from "@/lib/orphan-payment";
import {
  assertPlanReferenceAvailable,
  loadHeldPlanPayment,
  markHeldPlanPaymentActivated,
  PLAN_PAYMENT_RECORD_ERROR,
  recordHeldPlanPayment,
} from "@/lib/plan-payment";
import { isTerminalFulfillmentStatus } from "@/lib/unallocated-payment";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refresh() {
  try {
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/billing");
  } catch {
    // Plan activation still stands if cache refresh is unavailable.
  }
}

function requiredPlanMetadata(input: {
  interval?: string;
  tier?: string;
  amountCents: number;
}):
  | { ok: true; interval: PlanInterval; tier: PlanTier }
  | { ok: false; reason: string } {
  const matched = planFromAmount(input.amountCents);
  if (!matched) return { ok: false, reason: "amount_does_not_match_plan" };

  const interval = String(input.interval ?? "").trim();
  const tier = String(input.tier ?? "").trim();
  if (!interval || !tier) {
    return { ok: false, reason: "missing_plan_metadata" };
  }
  if (!isPlanInterval(interval) || !isPlanTier(tier) || tier === "free") {
    return { ok: false, reason: "invalid_plan_metadata" };
  }
  if (interval !== matched.interval || tier !== matched.tier) {
    return { ok: false, reason: "inconsistent_plan_metadata" };
  }
  return { ok: true, interval, tier };
}

function lookupErrorText(error: { message?: string; code?: string } | null) {
  return `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
}

function isLookupPermissionOrTransient(
  error: { message?: string; code?: string } | null,
) {
  if (!error) return false;
  const text = lookupErrorText(error);
  return (
    error.code === "42501" ||
    /permission denied|not authorized|jwt|timeout|timed out|connection|econnrefused|network|fetch failed/.test(
      text,
    )
  );
}

function isMissingTableError(
  error: { message?: string; code?: string } | null,
  table: string,
) {
  if (!error || isLookupPermissionOrTransient(error)) return false;
  const text = lookupErrorText(error);
  const named = text.includes(table.toLowerCase());
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  return (
    named &&
    (text.includes("does not exist") ||
      text.includes("could not find the table") ||
      text.includes("schema cache"))
  );
}

function isMissingColumnError(
  error: { message?: string; code?: string } | null,
  column: string,
) {
  if (!error || isLookupPermissionOrTransient(error)) return false;
  const text = lookupErrorText(error);
  const named = text.includes(column.toLowerCase());
  if (error.code === "42703" || error.code === "PGRST204") return true;
  return (
    named &&
    (text.includes("does not exist") ||
      text.includes("could not find") ||
      text.includes("schema cache"))
  );
}

function asUuid(value: string | null | undefined) {
  const trimmed = String(value ?? "").trim();
  return UUID_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

function intendedExpiry(input: {
  interval: PlanInterval;
  nextPaymentDate?: string | null;
}) {
  if (input.nextPaymentDate) {
    const parsed = new Date(input.nextPaymentDate);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return planPeriodEnd(input.interval);
}

async function lookupVendorByPaystackCode(
  admin: ReturnType<typeof createAdminSupabase>,
  input: { customerCode?: string | null; subscriptionCode?: string | null },
) {
  if (!input.subscriptionCode && !input.customerCode) {
    return { ok: true as const, vendorId: null as string | null };
  }

  let secrets = admin.from("profile_secrets").select("vendor_id");
  if (input.subscriptionCode) {
    secrets = secrets.eq("paystack_subscription_code", input.subscriptionCode);
  } else {
    secrets = secrets.eq("paystack_customer_code", input.customerCode);
  }
  const secretRow = await secrets.maybeSingle();
  const secretsTableMissing = isMissingTableError(secretRow.error, "profile_secrets");
  const secretsColumnMissing =
    isMissingColumnError(secretRow.error, "paystack_customer_code") ||
    isMissingColumnError(secretRow.error, "paystack_subscription_code");
  if (secretRow.error && !secretsTableMissing && !secretsColumnMissing) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }
  if (!secretRow.error && secretRow.data?.vendor_id) {
    return { ok: true as const, vendorId: String(secretRow.data.vendor_id) };
  }

  let legacy = admin.from("profiles").select("id");
  if (input.subscriptionCode) {
    legacy = legacy.eq("paystack_subscription_code", input.subscriptionCode);
  } else {
    legacy = legacy.eq("paystack_customer_code", input.customerCode);
  }
  const profileRow = await legacy.maybeSingle();
  const legacyColumn =
    input.subscriptionCode ? "paystack_subscription_code" : "paystack_customer_code";
  if (profileRow.error && !isMissingColumnError(profileRow.error, legacyColumn)) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }
  return {
    ok: true as const,
    vendorId: profileRow.error
      ? null
      : ((profileRow.data?.id as string | undefined) ?? null),
  };
}

async function resolvePlanVendor(input: {
  vendorId?: string | null;
  customerCode?: string | null;
}) {
  const admin = createAdminSupabase();
  const metadataVendor = asUuid(input.vendorId);
  if (input.vendorId && !metadataVendor) {
    return {
      ok: true as const,
      vendorId: null as string | null,
      intendedVendorId: null as string | null,
      reason: "invalid_vendor_id",
    };
  }

  const customerLookup = await lookupVendorByPaystackCode(admin, {
    customerCode: input.customerCode,
  });
  if (!customerLookup.ok) return customerLookup;

  if (
    metadataVendor &&
    customerLookup.vendorId &&
    metadataVendor !== customerLookup.vendorId
  ) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_IDENTITY_ERROR,
    };
  }

  const intendedVendorId = metadataVendor ?? customerLookup.vendorId;
  if (!intendedVendorId) {
    return {
      ok: true as const,
      vendorId: null as string | null,
      intendedVendorId: null as string | null,
      reason: "missing_vendor",
    };
  }

  const profile = await admin
    .from("profiles")
    .select("id")
    .eq("id", intendedVendorId)
    .maybeSingle();
  if (profile.error) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }
  if (!profile.data?.id) {
    return {
      ok: true as const,
      vendorId: null as string | null,
      intendedVendorId,
      reason: "unknown_vendor",
    };
  }

  return {
    ok: true as const,
    vendorId: intendedVendorId,
    intendedVendorId,
    reason: null as string | null,
  };
}

function planPaymentMetadata(input: {
  vendorId?: string | null;
  intendedVendorId?: string | null;
  interval?: string | null;
  tier?: string | null;
  originalInterval?: string | null;
  originalTier?: string | null;
  customerCode?: string | null;
  reason?: string | null;
}) {
  return {
    kind: "held_plan",
    vendor_id: input.intendedVendorId ?? input.vendorId ?? null,
    interval: input.originalInterval ?? input.interval ?? null,
    tier: input.originalTier ?? input.tier ?? null,
    customer_code: input.customerCode ?? null,
    reason: input.reason ?? null,
    original_vendor_id: input.vendorId ?? null,
    original_interval: input.originalInterval ?? input.interval ?? null,
    original_tier: input.originalTier ?? input.tier ?? null,
  };
}

async function activateVendorPlan(input: {
  vendorId: string;
  customerCode?: string | null;
  interval: PlanInterval;
  tier: PlanTier;
  expiresAt: Date;
}) {
  const admin = createAdminSupabase();
  const current = await loadProfileSecrets(input.vendorId);
  const sub = input.customerCode
    ? await findPaystackSubscription(input.customerCode).catch(() => null)
    : null;

  const patch: Record<string, unknown> = {
    plan_status: "active",
    plan_interval: input.interval,
    plan_tier: input.tier,
    plan_expires_at: input.expiresAt.toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { error } = await admin.from("profiles").update(patch).eq("id", input.vendorId);
  if (error && /plan_tier/i.test(error.message)) {
    delete patch.plan_tier;
    const retry = await admin.from("profiles").update(patch).eq("id", input.vendorId);
    if (retry.error) {
      return { ok: false as const, retryable: true as const, error: retry.error.message };
    }
  } else if (error) {
    return { ok: false as const, retryable: true as const, error: error.message };
  }

  const secretPatch: {
    paystack_customer_code?: string | null;
    paystack_subscription_code?: string | null;
    paystack_email_token?: string | null;
  } = {};
  if (input.customerCode) secretPatch.paystack_customer_code = input.customerCode;
  if (sub?.subscription_code) {
    secretPatch.paystack_subscription_code = sub.subscription_code;
  }
  if (sub?.email_token) secretPatch.paystack_email_token = sub.email_token;
  if (Object.keys(secretPatch).length > 0) {
    await patchProfileSecrets(input.vendorId, secretPatch);
  }

  const oldCode = current.paystack_subscription_code;
  const oldToken = current.paystack_email_token;
  if (
    oldCode &&
    oldToken &&
    sub?.subscription_code &&
    oldCode !== sub.subscription_code
  ) {
    await disablePaystackSubscription(oldCode, oldToken).catch(() => null);
  }

  try {
    await askHeldReview(input.vendorId);
  } catch {
    // Asking for a review must never undo a paid plan.
  }
  try {
    const { applyHeldFeeToSubaccount } = await import("@/lib/held-fee");
    await applyHeldFeeToSubaccount(input.vendorId);
  } catch {
    // Plan is active even if subaccount fee sync lags.
  }
  refresh();
  return { ok: true as const };
}

export async function fulfillHeldPlan(input: {
  vendorId?: string | null;
  customerCode?: string | null;
  interval?: string;
  tier?: string;
  amountCents: number;
  nextPaymentDate?: string | null;
  reference?: string | null;
  provider?: PaymentProvider;
}) {
  const reference = String(input.reference ?? "").trim();
  const provider = input.provider ?? "paystack";
  if (!reference) {
    return {
      ok: false as const,
      retryable: true as const,
      error: "Successful plan charge is missing a payment reference.",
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

  const existing = await loadHeldPlanPayment(admin, reference);
  if (!existing.ok) return existing;

  if (existing.row) {
    if (existing.row.provider !== provider) {
      return {
        ok: false as const,
        retryable: true as const,
        error: PAYMENT_IDENTITY_ERROR,
      };
    }
    if (existing.row.amount_cents !== Math.max(0, Math.round(input.amountCents))) {
      return {
        ok: false as const,
        retryable: true as const,
        error: PAYMENT_IDENTITY_ERROR,
      };
    }
    const incomingVendor = asUuid(input.vendorId);
    if (
      incomingVendor &&
      existing.row.vendor_id &&
      incomingVendor !== existing.row.vendor_id
    ) {
      return {
        ok: false as const,
        retryable: true as const,
        error: PAYMENT_IDENTITY_ERROR,
      };
    }
    if (isTerminalFulfillmentStatus(existing.row.reconciliation_status)) {
      if (
        existing.row.outcome === "activated" &&
        existing.row.reconciliation_status === "resolved"
      ) {
        return { ok: true as const };
      }
      return {
        ok: false as const,
        unchanged: true as const,
        fulfillmentStatus: existing.row.reconciliation_status,
        error: "Plan payment is already in a protected state.",
      };
    }
    if (existing.row.outcome === "unresolved") {
      return {
        ok: false as const,
        unresolvedRecorded: true as const,
        reconciliationStatus: existing.row.reconciliation_status,
        error: "Plan payment is recorded for reconciliation.",
      };
    }
  }

  const planMeta = requiredPlanMetadata(input);
  const resolved = await resolvePlanVendor({
    vendorId: input.vendorId,
    customerCode: input.customerCode,
  });
  if (!resolved.ok) return resolved;

  if (existing.row?.vendor_id && resolved.intendedVendorId && existing.row.vendor_id !== resolved.intendedVendorId) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_IDENTITY_ERROR,
    };
  }

  const interval = planMeta.ok ? planMeta.interval : null;
  const tier = planMeta.ok ? planMeta.tier : null;
  const expiresAt =
    existing.row?.intended_expires_at
      ? new Date(existing.row.intended_expires_at)
      : interval
        ? intendedExpiry({ interval, nextPaymentDate: input.nextPaymentDate })
        : null;

  const canActivate = Boolean(planMeta.ok && resolved.vendorId && interval && tier && expiresAt);
  const recorded = await recordHeldPlanPayment({
    provider,
    reference,
    amountCents: input.amountCents,
    vendorId: existing.row?.vendor_id ?? resolved.intendedVendorId,
    interval: input.interval ?? null,
    tier: input.tier ?? null,
    intendedExpiresAt: expiresAt ? expiresAt.toISOString() : null,
    outcome: canActivate ? "pending" : "unresolved",
    metadata: planPaymentMetadata({
      vendorId: input.vendorId,
      intendedVendorId: resolved.intendedVendorId,
      interval: input.interval ?? null,
      tier: input.tier ?? null,
      originalInterval: input.interval ?? null,
      originalTier: input.tier ?? null,
      customerCode: input.customerCode,
      reason: !planMeta.ok ? planMeta.reason : resolved.reason,
    }),
  });
  if (!recorded.ok) return recorded;

  if (isTerminalFulfillmentStatus(recorded.row.reconciliation_status)) {
    if (
      recorded.row.outcome === "activated" &&
      recorded.row.reconciliation_status === "resolved"
    ) {
      return { ok: true as const };
    }
    return {
      ok: false as const,
      unchanged: true as const,
      fulfillmentStatus: recorded.row.reconciliation_status,
      error: "Plan payment is already in a protected state.",
    };
  }

  if (recorded.row.outcome === "unresolved") {
    return {
      ok: false as const,
      unresolvedRecorded: true as const,
      reconciliationStatus: recorded.row.reconciliation_status,
      error: "Plan payment is recorded for reconciliation.",
    };
  }

  if (recorded.row.outcome === "activated") {
    return { ok: true as const };
  }

  if (!resolved.vendorId || !interval || !tier) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }

  const storedExpiry = recorded.row.intended_expires_at
    ? new Date(recorded.row.intended_expires_at)
    : expiresAt;
  if (!storedExpiry || Number.isNaN(storedExpiry.getTime())) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PLAN_PAYMENT_RECORD_ERROR,
    };
  }

  const activated = await activateVendorPlan({
    vendorId: resolved.vendorId,
    customerCode: input.customerCode,
    interval: (recorded.row.plan_interval as PlanInterval) || interval,
    tier: (recorded.row.plan_tier as PlanTier) || tier,
    expiresAt: storedExpiry,
  });
  if (!activated.ok) return activated;

  const marked = await markHeldPlanPaymentActivated({
    reference,
    vendorId: resolved.vendorId,
    amountCents: input.amountCents,
  });
  if (!marked.ok) return marked;
  return { ok: true as const };
}

export async function fulfillHeldPlanReference(reference: string) {
  const tx = await verifyPaystack(reference);
  if (tx.status !== "success") {
    return { ok: false as const, error: "Payment is still processing." };
  }
  if (tx.metadata?.booking_id) {
    return { ok: false as const, error: "That was a booking deposit, not Held." };
  }
  const metaKind =
    typeof tx.metadata?.kind === "string" ? tx.metadata.kind : "";
  if (metaKind !== "held_plan") {
    return { ok: false as const, error: "That payment is not a Held plan." };
  }

  return fulfillHeldPlan({
    vendorId: tx.metadata?.vendor_id,
    customerCode: tx.customer?.customer_code,
    interval: tx.metadata?.interval,
    tier: tx.metadata?.tier,
    amountCents: tx.amount,
    reference: tx.reference || reference,
    provider: "paystack",
  });
}

export async function markPlanPastDue(input: {
  subscriptionCode?: string | null;
  customerCode?: string | null;
}) {
  const admin = createAdminSupabase();
  const lookup = await lookupVendorByPaystackCode(admin, {
    subscriptionCode: input.subscriptionCode,
    customerCode: input.customerCode,
  });
  if (!lookup.ok) return lookup;
  const vendorId = lookup.vendorId;
  if (!vendorId) return { ok: true as const };

  const { error } = await admin
    .from("profiles")
    .update({
      plan_status: "past_due",
      plan_tier: "free",
      plan_expires_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", vendorId);
  if (error) return { ok: false as const, error: error.message };

  try {
    const { applyHeldFeeToSubaccount } = await import("@/lib/held-fee");
    await applyHeldFeeToSubaccount(vendorId);
  } catch {
    // Fee sync can retry on next bank save.
  }
  refresh();

  try {
    if (isResendConfigured()) {
      const { data: profile } = await admin
        .from("profiles")
        .select("display_name")
        .eq("id", vendorId)
        .maybeSingle();
      const { data: userData } = await admin.auth.admin.getUserById(vendorId);
      const email = userData.user?.email;
      if (email) {
        const { planPastDueMail } = await import("@/lib/email");
        await sendMail({
          to: email,
          ...planPastDueMail({
            name: (profile?.display_name as string) || "there",
            billingUrl: `${publicAppUrl()}/dashboard/billing`,
          }),
        });
      }
    }
  } catch {
    // Past-due status still stands if mail does not send.
  }

  return { ok: true as const };
}

async function askHeldReview(vendorId: string) {
  if (!isResendConfigured()) return;
  const admin = createAdminSupabase();
  const { data: profile, error } = await admin
    .from("profiles")
    .select("display_name, review_ask_sent_at")
    .eq("id", vendorId)
    .maybeSingle();
  if (error || !profile || profile.review_ask_sent_at) return;

  const { data: review } = await admin
    .from("held_reviews")
    .select("id")
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (review) return;

  const { data: userData } = await admin.auth.admin.getUserById(vendorId);
  const email = userData.user?.email;
  if (!email) return;

  const origin = publicAppUrl();
  const name = (profile.display_name as string) || "there";
  await sendMail({
    to: email,
    ...heldEmail({
      subject: "A quick note about Held",
      preview: "After a booked visit ends, Held may ask for one sentence of feedback.",
      heading: "Share a short review",
      intro: `Hi ${name}. After a booked visit ends, Held may ask for one sentence about your experience. If you submit it, it can appear on bookheld.app.`,
      cta: { label: "Open dashboard", href: `${origin}/dashboard` },
    }),
  });
  await admin
    .from("profiles")
    .update({
      review_ask_sent_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", vendorId)
    .is("review_ask_sent_at", null);
}
