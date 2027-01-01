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
  findVendorIdByPaystack,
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

function refresh() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/billing");
}

function intervalFromCharge(input: {
  interval?: string;
  amountCents: number;
}): PlanInterval {
  const matched = planFromAmount(input.amountCents);
  if (!matched) return "monthly";
  if (isPlanInterval(input.interval ?? "") && input.interval === matched.interval) {
    return input.interval as PlanInterval;
  }
  return matched.interval;
}

function tierFromCharge(input: {
  tier?: string;
  amountCents: number;
}): PlanTier {
  const matched = planFromAmount(input.amountCents);
  if (!matched) return "free";
  if (isPlanTier(input.tier ?? "") && input.tier === matched.tier) {
    return input.tier as PlanTier;
  }
  return matched.tier;
}

export async function fulfillHeldPlan(input: {
  vendorId?: string | null;
  customerCode?: string | null;
  interval?: string;
  tier?: string;
  amountCents: number;
  nextPaymentDate?: string | null;
}) {
  const admin = createAdminSupabase();
  let vendorId = input.vendorId ?? null;

  if (!vendorId && input.customerCode) {
    vendorId = await findVendorIdByPaystack({
      customerCode: input.customerCode,
    });
  }

  if (!vendorId) return { ok: true as const };

  if (!planFromAmount(input.amountCents)) {
    return { ok: false as const, error: "That payment does not match a Held plan." };
  }

  const interval = intervalFromCharge(input);
  const tier = tierFromCharge(input);
  const expiresAt = input.nextPaymentDate
    ? new Date(input.nextPaymentDate)
    : planPeriodEnd(interval);

  const current = await loadProfileSecrets(vendorId);

  const sub = input.customerCode
    ? await findPaystackSubscription(input.customerCode).catch(() => null)
    : null;

  const patch: Record<string, unknown> = {
    plan_status: "active",
    plan_interval: interval,
    plan_tier: tier,
    plan_expires_at: expiresAt.toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { error } = await admin.from("profiles").update(patch).eq("id", vendorId);
  if (error && /plan_tier/i.test(error.message)) {
    delete patch.plan_tier;
    const retry = await admin.from("profiles").update(patch).eq("id", vendorId);
    if (retry.error) return { ok: false as const, error: retry.error.message };
  } else if (error) {
    return { ok: false as const, error: error.message };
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
    await patchProfileSecrets(vendorId, secretPatch);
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
    await askHeldReview(vendorId);
  } catch {
    // Asking for a review must never undo a paid plan.
  }
  try {
    const { applyHeldFeeToSubaccount } = await import("@/lib/held-fee");
    await applyHeldFeeToSubaccount(vendorId);
  } catch {
    // Plan is active even if subaccount fee sync lags.
  }
  refresh();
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
  });
}

export async function markPlanPastDue(input: {
  subscriptionCode?: string | null;
  customerCode?: string | null;
}) {
  const vendorId = await findVendorIdByPaystack({
    subscriptionCode: input.subscriptionCode,
    customerCode: input.customerCode,
  });
  if (!vendorId) return { ok: true as const };

  const admin = createAdminSupabase();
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
