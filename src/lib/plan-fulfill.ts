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
  const fromAmount = planFromAmount(input.amountCents).interval;
  if (isPlanInterval(input.interval ?? "") && input.interval === fromAmount) {
    return input.interval as PlanInterval;
  }
  return fromAmount;
}

function tierFromCharge(input: {
  tier?: string;
  amountCents: number;
}): PlanTier {
  const fromAmount = planFromAmount(input.amountCents).tier;
  if (isPlanTier(input.tier ?? "") && input.tier === fromAmount) {
    return input.tier as PlanTier;
  }
  return fromAmount;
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
    const { data } = await admin
      .from("profiles")
      .select("id")
      .eq("paystack_customer_code", input.customerCode)
      .maybeSingle();
    vendorId = (data?.id as string | undefined) ?? null;
  }

  if (!vendorId) return { ok: true as const };

  const interval = intervalFromCharge(input);
  const tier = tierFromCharge(input);
  const expiresAt = input.nextPaymentDate
    ? new Date(input.nextPaymentDate)
    : planPeriodEnd(interval);

  const { data: current } = await admin
    .from("profiles")
    .select("paystack_subscription_code, paystack_email_token")
    .eq("id", vendorId)
    .maybeSingle();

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
  if (input.customerCode) patch.paystack_customer_code = input.customerCode;
  if (sub?.subscription_code) patch.paystack_subscription_code = sub.subscription_code;
  if (sub?.email_token) patch.paystack_email_token = sub.email_token;

  const { error } = await admin.from("profiles").update(patch).eq("id", vendorId);
  if (error && /plan_tier/i.test(error.message)) {
    delete patch.plan_tier;
    const retry = await admin.from("profiles").update(patch).eq("id", vendorId);
    if (retry.error) return { ok: false as const, error: retry.error.message };
  } else if (error) {
    return { ok: false as const, error: error.message };
  }

  const oldCode = current?.paystack_subscription_code as string | null | undefined;
  const oldToken = current?.paystack_email_token as string | null | undefined;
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
  const admin = createAdminSupabase();
  let query = admin.from("profiles").update({
    plan_status: "past_due",
    plan_expires_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  if (input.subscriptionCode) {
    query = query.eq("paystack_subscription_code", input.subscriptionCode);
  } else if (input.customerCode) {
    query = query.eq("paystack_customer_code", input.customerCode);
  } else {
    return { ok: true as const };
  }

  const { error } = await query;
  if (error) return { ok: false as const, error: error.message };
  refresh();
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
      subject: "One line about Held",
      preview: "If a booked time ended, Held will ask for one sentence.",
      heading: "One line, if you wish.",
      intro: `Hi ${name}. After a booked time ends, Held will ask for one sentence. Submitting it can show on bookheld.app.`,
      cta: { label: "Open the dashboard", href: `${origin}/dashboard` },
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
