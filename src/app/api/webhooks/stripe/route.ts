import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { fulfillCheckoutSession } from "@/lib/stripe-fulfill";
import { isStripeConfigured } from "@/lib/supabase/config";

export async function POST(request: NextRequest) {
  if (!isStripeConfigured() || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  }

  const raw = await request.text();
  let event;
  try {
    event = getStripe().webhooks.constructEvent(
      raw,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const result = await fulfillCheckoutSession(event.data.object);
    if (!result.ok) {
      if ("retryable" in result && result.retryable) {
        return NextResponse.json({ error: result.error }, { status: 500 });
      }
      if (
        "unchanged" in result &&
        result.unchanged &&
        "fulfillmentStatus" in result
      ) {
        return NextResponse.json({
          ok: true,
          unchanged: true,
          fulfillment: result.fulfillmentStatus,
        });
      }
      if ("cancelled" in result && result.cancelled) {
        return NextResponse.json({
          ok: true,
          cancelled: true,
          fulfillment:
            "fulfillmentStatus" in result
              ? ((result as { fulfillmentStatus?: string | null }).fulfillmentStatus ?? null)
              : null,
        });
      }
      if ("unallocated" in result && result.unallocated) {
        return NextResponse.json({
          ok: false,
          fulfillment: "unallocated",
          error: result.error,
        });
      }
      const permanent = [
        "This hold is no longer open for payment.",
        "Paid amount does not cover the deposit.",
        "Paid amount does not cover the rest.",
        "That time was taken.",
        "This booking cannot take the rest.",
        "This booking was cancelled.",
        "Payment is not complete.",
        "Missing booking.",
      ];
      if (permanent.some((item) => String(result.error ?? "").startsWith(item))) {
        return NextResponse.json({ ok: false, error: result.error });
      }
      return NextResponse.json({ error: result.error }, { status: 500 });
    }
  }

  if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    const result = await fulfillCheckoutSession(event.data.object, "cancel");
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}
