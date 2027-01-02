import { NextRequest, NextResponse } from "next/server";
import { fulfillBalance, fulfillPayment } from "@/lib/payment-fulfill";
import {
  bookingIdFromReference,
  parsePaystackMetadata,
} from "@/lib/paystack-confirm";
import {
  fulfillHeldPlan,
  markPlanPastDue,
} from "@/lib/plan-fulfill";
import { paystackSignatureOk } from "@/lib/paystack";
import { securityLog } from "@/lib/security/log";
import { isPaystackConfigured } from "@/lib/supabase/config";
import { recordOrphanPayment } from "@/lib/orphan-payment";
import { webhookMayAcknowledge } from "@/lib/unallocated-payment";

type PaystackEvent = {
  event?: string;
  data?: {
    status?: string;
    amount?: number;
    reference?: string;
    metadata?: {
      booking_id?: string;
      kind?: string;
      vendor_id?: string;
        interval?: string;
        tier?: string;
      };
    customer?: { customer_code?: string };
    subscription_code?: string;
    next_payment_date?: string;
  };
};

export async function POST(request: NextRequest) {
  if (!isPaystackConfigured()) {
    return NextResponse.json({ error: "Paystack is not configured." }, { status: 503 });
  }

  const raw = await request.text();
  if (!paystackSignatureOk(raw, request.headers.get("x-paystack-signature"))) {
    securityLog("paystack_webhook_bad_signature", {}, "warn");
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  let event: PaystackEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad payload." }, { status: 400 });
  }

  const data = event.data;
  if (event.event === "charge.success" && data?.status === "success") {
    const meta = parsePaystackMetadata(data.metadata);
    const bookingId =
      meta.booking_id ||
      (data.reference ? bookingIdFromReference(data.reference) : null);
    if (bookingId && data.reference) {
      const expected = meta.charge_amount;
      const result =
        meta.kind === "balance" || data.reference.startsWith("heldbal_")
          ? await fulfillBalance({
              bookingId,
              reference: data.reference,
              amountCents: data.amount ?? 0,
              provider: "paystack",
              expectedCents: expected,
            })
          : await fulfillPayment({
              bookingId,
              reference: data.reference,
              amountCents: data.amount ?? 0,
              provider: "paystack",
              expectedCents: expected,
            });
      if (!result.ok) {
        securityLog(
          "paystack_webhook_fulfill_failed",
          { bookingId, error: result.error },
          "warn",
        );
        if ("retryable" in result && result.retryable) {
          return NextResponse.json({ error: result.error }, { status: 500 });
        }
        if (!webhookMayAcknowledge(result)) {
          return NextResponse.json({ error: result.error }, { status: 500 });
        }
        if ("orphanRecorded" in result && result.orphanRecorded) {
          return NextResponse.json({
            ok: true,
            orphan: true,
            reconciliation: result.reconciliationStatus,
          });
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
            fulfillment: "fulfillmentStatus" in result ? result.fulfillmentStatus : null,
          });
        }
        if ("unallocated" in result && result.unallocated) {
          return NextResponse.json({
            ok: false,
            fulfillment: "unallocated",
            error: result.error,
          });
        }
        return NextResponse.json({
          ok: false,
          error: result.error,
          fulfillment:
            "fulfillmentStatus" in result ? result.fulfillmentStatus : undefined,
        });
      }
    } else if (meta.kind === "held_plan") {
      if (!data.reference) {
        securityLog("paystack_webhook_plan_missing_reference", {}, "warn");
        return NextResponse.json(
          { error: "Successful plan charge is missing a payment reference." },
          { status: 500 },
        );
      }
      const result = await fulfillHeldPlan({
        vendorId: meta.vendor_id,
        customerCode: data.customer?.customer_code,
        interval: meta.interval,
        tier: meta.tier,
        amountCents: data.amount ?? 0,
        nextPaymentDate: data.next_payment_date,
        reference: data.reference,
        provider: "paystack",
      });
      if (!result.ok) {
        securityLog(
          "paystack_webhook_plan_failed",
          { error: result.error },
          "warn",
        );
        if ("retryable" in result && result.retryable) {
          return NextResponse.json({ error: result.error }, { status: 500 });
        }
        if ("unresolvedRecorded" in result && result.unresolvedRecorded) {
          return NextResponse.json({
            ok: true,
            unresolved: true,
            reconciliation: result.reconciliationStatus,
          });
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
        return NextResponse.json(
          { error: "Plan fulfillment failed." },
          { status: 500 },
        );
      }
    } else {
      // A verified successful charge with no booking id is not a plan payment.
      // Record it before acknowledging. Do not fall through to HTTP 200.
      if (!data.reference) {
        securityLog("paystack_webhook_unclassified_charge", {}, "warn");
        return NextResponse.json(
          { error: "Successful charge is missing a payment reference." },
          { status: 500 },
        );
      }
      const orphan = await recordOrphanPayment({
        provider: "paystack",
        reference: data.reference,
        amountCents: data.amount ?? 0,
        bookingId: bookingId,
        metadata: {
          reason: "missing_booking_metadata",
          kind: meta.kind ?? null,
        },
      });
      if (!orphan.ok) {
        return NextResponse.json({ error: orphan.error }, { status: 500 });
      }
      return NextResponse.json({
        ok: true,
        orphan: true,
        reconciliation: orphan.reconciliationStatus,
      });
    }
  }

  if (
    event.event === "invoice.payment_failed" ||
    event.event === "subscription.not_renewed"
  ) {
    await markPlanPastDue({
      subscriptionCode: data?.subscription_code,
      customerCode: data?.customer?.customer_code,
    });
  }

  return NextResponse.json({ ok: true });
}
