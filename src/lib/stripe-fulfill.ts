import Stripe from "stripe";
import { recordOrphanPayment } from "@/lib/orphan-payment";
import { fulfillPayment } from "@/lib/payment-fulfill";

export async function fulfillCheckoutSession(
  session: Stripe.Checkout.Session,
  mode: "paid" | "cancel" = "paid",
) {
  const bookingId = session.metadata?.booking_id;
  if (!bookingId) {
    if (mode === "cancel") {
      return { ok: false as const, error: "Missing booking." };
    }
    if (session.payment_status !== "paid") {
      return { ok: false as const, error: "Payment is not complete." };
    }
    const orphan = await recordOrphanPayment({
      provider: "stripe",
      reference: session.id,
      amountCents: session.amount_total ?? 0,
      bookingId: null,
      metadata: {
        reason: "missing_booking_metadata",
        payment_status: session.payment_status,
      },
    });
    if (!orphan.ok) {
      return {
        ok: false as const,
        retryable: true as const,
        error: orphan.error,
      };
    }
    return {
      ok: false as const,
      orphanRecorded: true as const,
      reconciliationStatus: orphan.reconciliationStatus,
      error: "Missing booking.",
    };
  }

  if (mode === "cancel") {
    return fulfillPayment({
      bookingId,
      reference: session.id,
      amountCents: 0,
      provider: "stripe",
      mode: "cancel",
    });
  }

  if (session.payment_status !== "paid") {
    return { ok: false as const, error: "Payment is not complete." };
  }

  return fulfillPayment({
    bookingId,
    reference: session.id,
    amountCents: session.amount_total ?? 0,
    provider: "stripe",
  });
}
