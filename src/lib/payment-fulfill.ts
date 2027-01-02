import { cancelledBookingIsClosed } from "@/lib/cancellation";
import { grantOnPaidBooking } from "@/lib/client-packages";
import { upsertClientFromBooking } from "@/lib/clients";
import { deleteGoogleEvent } from "@/lib/google-calendar";
import { holdIsLive } from "@/lib/hold";
import { removeBookingMeeting, syncGoogleEvent } from "@/lib/meeting";
import type { PaymentProvider } from "@/lib/gateways";
import { notifyBooking } from "@/lib/notify";
import { loadProfileSecrets } from "@/lib/profile-secrets";
import { recoverableHoldGroup, seriesMemberIds } from "@/lib/series";
import { securityLog } from "@/lib/security/log";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  PAYMENT_AMOUNT_CHECK_ERROR,
  PAYMENT_IDENTITY_ERROR,
  assertStoredPaymentAmount,
  isPaymentIdentityMismatch,
  recordOrphanPayment,
} from "@/lib/orphan-payment";
import {
  MISSING_035_ERROR,
  isFulfillmentStatus,
  isRecordedFulfillmentStatus,
  isTerminalFulfillmentStatus,
  missingFulfillmentMarker,
  unallocatedRecordResult,
} from "@/lib/unallocated-payment";

export { syncGoogleEvent } from "@/lib/meeting";

type Admin = ReturnType<typeof createAdminSupabase>;

type BookingRow = {
  id: string;
  vendor_id: string;
  status: string;
  hold_token?: string | null;
  series_id?: string | null;
  deposit_cents?: number | null;
  hold_until?: string | null;
  created_at?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  google_event_id?: string | null;
  cancellation_reason?: string | null;
};

const CANCELLED_BOOKING_ERROR = "This booking was cancelled.";

async function recordUnallocatedPayment(
  admin: Admin,
  input: {
    bookingId: string;
    reference: string;
    amountCents: number;
    provider: PaymentProvider;
  },
) {
  const written = await admin.rpc("record_unallocated_payment", {
    p_booking_id: input.bookingId,
    p_reference: input.reference,
    p_amount_cents: input.amountCents,
    p_provider: input.provider,
  });
  if (written.error) {
    if (isPaymentIdentityMismatch(written.error.message)) {
      return {
        ok: false as const,
        retryable: true as const,
        error: PAYMENT_IDENTITY_ERROR,
      };
    }
    const failed = unallocatedRecordResult(written.error.message);
    if (!failed.ok) return failed;
    return {
      ok: false as const,
      retryable: true as const,
      error: "Could not record the paid but unallocated booking.",
    };
  }
  const fulfillmentStatus = String(written.data ?? "");
  if (!isRecordedFulfillmentStatus(fulfillmentStatus)) {
    return {
      ok: false as const,
      retryable: true as const,
      error: "Could not record the paid but unallocated booking.",
    };
  }
  return {
    ok: true as const,
    fulfillmentStatus,
    unchanged:
      isTerminalFulfillmentStatus(fulfillmentStatus) ||
      fulfillmentStatus === "allocated" ||
      fulfillmentStatus === "cancelled",
  };
}

async function recordClosedPayment(
  admin: Admin,
  input: {
    bookingId: string;
    reference: string;
    amountCents: number;
    provider: PaymentProvider;
  },
) {
  const written = await admin.rpc("record_closed_payment", {
    p_booking_id: input.bookingId,
    p_reference: input.reference,
    p_amount_cents: input.amountCents,
    p_provider: input.provider,
  });
  if (written.error) {
    if (isPaymentIdentityMismatch(written.error.message)) {
      return {
        ok: false as const,
        retryable: true as const,
        error: PAYMENT_IDENTITY_ERROR,
      };
    }
    const failed = unallocatedRecordResult(written.error.message);
    if (!failed.ok) return failed;
    return {
      ok: false as const,
      retryable: true as const,
      error: "Could not record the paid cancelled booking.",
    };
  }
  const fulfillmentStatus = String(written.data ?? "");
  if (!isRecordedFulfillmentStatus(fulfillmentStatus)) {
    return {
      ok: false as const,
      retryable: true as const,
      error: "Could not record the paid cancelled booking.",
    };
  }
  return {
    ok: true as const,
    fulfillmentStatus,
    unchanged:
      isTerminalFulfillmentStatus(fulfillmentStatus) ||
      fulfillmentStatus === "allocated" ||
      fulfillmentStatus === "unallocated",
  };
}

async function recordPermanentPaymentFailure(
  admin: Admin,
  input: {
    bookingId: string;
    reference: string;
    amountCents: number;
    provider: PaymentProvider;
  },
  booking: BookingRow,
) {
  if (
    cancelledBookingIsClosed({
      status: booking.status,
      cancellationReason: booking.cancellation_reason,
    })
  ) {
    return recordClosedPayment(admin, input);
  }
  return recordUnallocatedPayment(admin, input);
}

async function loadBooking(admin: Admin, bookingId: string) {
  const full = await admin
    .from("bookings")
    .select(
      "id, vendor_id, status, hold_token, series_id, deposit_cents, hold_until, created_at, starts_at, ends_at, google_event_id, cancellation_reason",
    )
    .eq("id", bookingId)
    .maybeSingle();
  if (!full.error && full.data) return full.data as BookingRow;

  const lean = await admin
    .from("bookings")
    .select(
      "id, vendor_id, status, hold_token, series_id, deposit_cents, created_at, starts_at, ends_at, google_event_id",
    )
    .eq("id", bookingId)
    .maybeSingle();
  return (lean.data as BookingRow | null) ?? null;
}

/** Confirmed or live-pending bookings that collide with this window (excluding own ids). */
async function hasLiveOverlap(
  admin: Admin,
  booking: BookingRow,
  excludeIds: string[],
) {
  if (!booking.vendor_id || !booking.starts_at || !booking.ends_at) return false;
  const { data } = await admin
    .from("bookings")
    .select("id, status, hold_until, created_at")
    .eq("vendor_id", booking.vendor_id)
    .in("status", ["confirmed", "pending"])
    .lt("starts_at", booking.ends_at)
    .gt("ends_at", booking.starts_at);

  for (const row of data ?? []) {
    const id = row.id as string;
    if (excludeIds.includes(id)) continue;
    if (row.status === "confirmed") return true;
    if (
      row.status === "pending" &&
      holdIsLive(
        row.hold_until as string | null,
        row.created_at as string | null,
      )
    ) {
      return true;
    }
  }
  return false;
}

export async function fulfillPayment(input: {
  bookingId: string;
  reference: string;
  amountCents: number;
  provider: PaymentProvider;
  mode?: "paid" | "cancel";
  expectedCents?: number;
}) {
  const admin = createAdminSupabase();

  if (input.mode === "cancel") {
    const booking = await loadBooking(admin, input.bookingId);
    const token = booking?.hold_token ?? null;
    if (token) {
      await admin
        .from("bookings")
        .update({ status: "cancelled", cancellation_reason: "checkout_expired" })
        .eq("hold_token", token)
        .eq("status", "pending");
    } else {
      await admin
        .from("bookings")
        .update({ status: "cancelled", cancellation_reason: "checkout_expired" })
        .eq("id", input.bookingId)
        .eq("status", "pending");
    }
    if (booking?.google_event_id && booking.status === "confirmed") {
      const secrets = await loadProfileSecrets(booking.vendor_id);
      const { data: profile } = await admin
        .from("profiles")
        .select("google_calendar_id")
        .eq("id", booking.vendor_id)
        .maybeSingle();
      if (secrets.google_refresh_token) {
        try {
          await deleteGoogleEvent({
            refreshToken: secrets.google_refresh_token,
            calendarId: profile?.google_calendar_id as string | null,
            eventId: booking.google_event_id,
          });
        } catch {
          // Calendar delete can fail without undoing cancel.
        }
      }
    }
    if (booking?.status === "confirmed") {
      try {
        await removeBookingMeeting(admin, input.bookingId);
      } catch {
        // Zoom delete can fail without undoing cancel.
      }
    }
    return { ok: true as const };
  }

  const booking = await loadBooking(admin, input.bookingId);
  if (!booking) {
    const orphan = await recordOrphanPayment({
      provider: input.provider,
      reference: input.reference,
      amountCents: input.amountCents,
      bookingId: input.bookingId,
      metadata: { booking_id: input.bookingId, reason: "booking_missing" },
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
      error: "Booking not found.",
    };
  }

  const { data: existingPayment } = await admin
    .from("payments")
    .select("stripe_id, status, fulfillment_status, booking_id, provider")
    .eq("stripe_id", input.reference)
    .maybeSingle();

  if (
    existingPayment &&
    (existingPayment.booking_id !== input.bookingId ||
      existingPayment.provider !== input.provider)
  ) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_IDENTITY_ERROR,
    };
  }
  if (existingPayment) {
    const amountCheck = await assertStoredPaymentAmount(
      admin,
      input.reference,
      input.amountCents,
    );
    if (!amountCheck.ok) {
      return {
        ok: false as const,
        retryable: true as const,
        error: amountCheck.error,
      };
    }
  }

  const paymentAllocated = existingPayment?.fulfillment_status === "allocated";

  // Intentional cancels, and historical cancels with no reason, stay cancelled.
  // Record the verified payment before acknowledging it. Do not allocate or refund.
  if (
    cancelledBookingIsClosed({
      status: booking.status,
      cancellationReason: booking.cancellation_reason,
    })
  ) {
    const recorded = await recordClosedPayment(admin, input);
    if (!recorded.ok) {
      return {
        ok: false as const,
        retryable: true as const,
        error: recorded.error,
      };
    }
    return {
      ok: false as const,
      cancelled: true as const,
      unchanged: true as const,
      fulfillmentStatus: recorded.fulfillmentStatus,
      error: CANCELLED_BOOKING_ERROR,
    };
  }

  if (isTerminalFulfillmentStatus(existingPayment?.fulfillment_status)) {
    return {
      ok: false as const,
      unchanged: true as const,
      fulfillmentStatus: existingPayment.fulfillment_status,
      error:
        "That time was taken. Contact the professional for a refund if you were charged.",
    };
  }

  // Pending is normal. Cancelled can still be recovered when Paystack settles
  // after the on-page hold ended (bank transfer / late webhook).
  if (
    booking.status !== "pending" &&
    booking.status !== "cancelled" &&
    booking.status !== "confirmed"
  ) {
    securityLog(
      "fulfill_reject_status",
      { bookingId: input.bookingId, status: booking.status },
      "warn",
    );
    const recorded = await recordPermanentPaymentFailure(admin, input, booking);
    if (!recorded.ok) {
      return {
        ok: false as const,
        retryable: true as const,
        error: recorded.error,
      };
    }
    return {
      ok: false as const,
      unchanged: recorded.unchanged,
      fulfillmentStatus: recorded.fulfillmentStatus,
      error: "This hold is no longer open for payment.",
    };
  }

  if (!holdIsLive(booking.hold_until, booking.created_at)) {
    // Paystack may settle after the on-page hold ends (bank transfer). Money
    // already cleared. Keep the row and confirm if the slot is free.
    securityLog(
      "fulfill_expired_hold_after_pay",
      { bookingId: input.bookingId },
      "warn",
    );
  }

  const group = await recoverableHoldGroup(
    admin,
    input.bookingId,
    booking.hold_token,
  );
  const recovered = group.length ? (group as BookingRow[]) : [booking];
  // After a completed allocation, later customer cancels stay cancelled.
  // Retries may still confirm leftover pending members.
  const members = paymentAllocated
    ? recovered.filter(
        (row) => row.status === "pending" || row.status === "confirmed",
      )
    : recovered;
  const ids = [...new Set(members.map((row) => row.id))];
  if (!ids.includes(input.bookingId) && booking.status !== "cancelled") {
    ids.push(input.bookingId);
  }
  if (ids.length === 0) {
    return { ok: true as const };
  }
  const allConfirmed = members.every((row) => row.status === "confirmed");
  if (allConfirmed && existingPayment?.status === "paid") {
    if (
      existingPayment.fulfillment_status !== "allocated" &&
      !isTerminalFulfillmentStatus(existingPayment.fulfillment_status)
    ) {
      await admin
        .from("payments")
        .update({ fulfillment_status: "allocated" })
        .eq("stripe_id", input.reference)
        .or(
          "fulfillment_status.is.null,fulfillment_status.eq.unallocated,fulfillment_status.eq.allocated",
        );
    }
    return { ok: true as const };
  }

  const depositDue = members.reduce(
    (sum, row) =>
      sum + Math.max(0, Number(row.deposit_cents ?? booking.deposit_cents ?? 0)),
    0,
  );
  // Prefer the amount we asked Paystack to charge (may be FX). Fall back to
  // studio-currency deposit sum only when metadata has no charge amount.
  const requiredCents =
    typeof input.expectedCents === "number" &&
    Number.isFinite(input.expectedCents) &&
    input.expectedCents > 0
      ? input.expectedCents
      : depositDue;

  if (requiredCents > 0 && input.amountCents + 2 < requiredCents) {
    securityLog(
      "fulfill_reject_underpay",
      {
        bookingId: input.bookingId,
        paid: input.amountCents,
        required: requiredCents,
      },
      "warn",
    );
    const recorded = await recordPermanentPaymentFailure(admin, input, booking);
    if (!recorded.ok) {
      return {
        ok: false as const,
        retryable: true as const,
        error: recorded.error,
      };
    }
    return {
      ok: false as const,
      unallocated: recorded.fulfillmentStatus === "unallocated",
      unchanged: recorded.unchanged,
      fulfillmentStatus: recorded.fulfillmentStatus,
      error: "Paid amount does not cover the deposit.",
    };
  }

  for (const member of members) {
    if (member.status === "confirmed") continue;
    if (await hasLiveOverlap(admin, member, ids)) {
      securityLog(
        "fulfill_reject_overlap",
        { bookingId: member.id },
        "warn",
      );
      const recorded = await recordUnallocatedPayment(admin, input);
      if (!recorded.ok) {
        return {
          ok: false as const,
          retryable: true as const,
          error: recorded.error,
        };
      }
      if (recorded.unchanged) {
        return {
          ok: false as const,
          unchanged: true as const,
          fulfillmentStatus: recorded.fulfillmentStatus,
          error:
            "That time was taken. Contact the professional for a refund if you were charged.",
        };
      }
      return {
        ok: false as const,
        unallocated: true as const,
        fulfillmentStatus: recorded.fulfillmentStatus,
        error:
          "That time was taken. Contact the professional for a refund if you were charged.",
      };
    }
  }

  let heldFee = { feeCents: 0, feePercent: 0, netCents: input.amountCents };
  try {
    const { data: vendorPlan } = await admin
      .from("profiles")
      .select("plan_status, plan_expires_at, plan_tier")
      .eq("id", booking.vendor_id)
      .maybeSingle();
    const { calculateHeldFeeCents } = await import("@/lib/held-fee");
    heldFee = calculateHeldFeeCents(input.amountCents, vendorPlan);
  } catch {
    // Fee snapshot is best-effort; Paystack percentage_charge still enforces.
  }

  const allocated = await admin.rpc("allocate_paid_bookings", {
    p_booking_ids: ids,
    p_reference: input.reference,
    p_amount_cents: input.amountCents,
    p_provider: input.provider,
    p_primary_booking: input.bookingId,
  });
  if (allocated.error) {
    if (isPaymentIdentityMismatch(allocated.error.message)) {
      return {
        ok: false as const,
        retryable: true as const,
        error: PAYMENT_IDENTITY_ERROR,
      };
    }
    if (missingFulfillmentMarker(allocated.error.message)) {
      return {
        ok: false as const,
        retryable: true as const,
        error: MISSING_035_ERROR,
      };
    }
    const recorded = await recordUnallocatedPayment(admin, input);
    if (!recorded.ok) {
      return {
        ok: false as const,
        retryable: true as const,
        error: recorded.error,
      };
    }
    if (recorded.unchanged) {
      return {
        ok: false as const,
        unchanged: true as const,
        fulfillmentStatus: recorded.fulfillmentStatus,
        error: allocated.error.message,
      };
    }
    return { ok: false as const, error: allocated.error.message };
  }
  if (isTerminalFulfillmentStatus(String(allocated.data ?? ""))) {
    return {
      ok: false as const,
      unchanged: true as const,
      fulfillmentStatus: String(allocated.data),
      error:
        "That time was taken. Contact the professional for a refund if you were charged.",
    };
  }
  if (allocated.data === "cancelled") {
    return {
      ok: false as const,
      cancelled: true as const,
      unchanged: true as const,
      fulfillmentStatus: "cancelled",
      error: CANCELLED_BOOKING_ERROR,
    };
  }
  if (allocated.data !== "allocated") {
    securityLog(
      "fulfill_unallocated",
      { bookingId: input.bookingId },
      "warn",
    );
    const fulfillmentStatus = String(allocated.data ?? "");
    if (!isRecordedFulfillmentStatus(fulfillmentStatus)) {
      return {
        ok: false as const,
        retryable: true as const,
        error: "Could not record the paid but unallocated booking.",
      };
    }
    return {
      ok: false as const,
      unallocated: true as const,
      fulfillmentStatus,
      error:
        "That time was taken. Contact the professional for a refund if you were charged.",
    };
  }

  const feePatch = {
    held_fee_cents: heldFee.feeCents,
    held_fee_percent: heldFee.feePercent,
  };
  const feeUpdate = await admin
    .from("payments")
    .update(feePatch)
    .eq("stripe_id", input.reference);
  if (feeUpdate.error && /held_fee/i.test(feeUpdate.error.message)) {
    // Fee snapshot is optional on older schemas.
  }

  for (const id of ids) {
    try {
      await syncGoogleEvent(admin, id);
    } catch (err) {
      console.error("Google Calendar sync failed", err);
    }
  }
  try {
    await notifyBooking(input.bookingId);
  } catch {
    // Deposit already landed. Mail can fail without undoing that.
  }
  const seriesId = booking.series_id;
  if (seriesId) {
    try {
      const membersOfSeries = await seriesMemberIds(admin, seriesId);
      const stamp = new Date().toISOString();
      for (const member of membersOfSeries) {
        if (member.id === input.bookingId) continue;
        await admin
          .from("bookings")
          .update({ notified_at: stamp })
          .eq("id", member.id)
          .is("notified_at", null);
      }
    } catch {
      // Extra stamps are optional.
    }
  } else {
    for (const id of ids) {
      if (id === input.bookingId) continue;
      try {
        await admin
          .from("bookings")
          .update({ notified_at: new Date().toISOString() })
          .eq("id", id)
          .is("notified_at", null);
      } catch {
        // Extra stamps are optional.
      }
    }
  }
  try {
    await grantOnPaidBooking(admin, input.bookingId);
  } catch {
    // Session balances are extra. The paid booking still stands.
  }
  try {
    const { data: clientRow } = await admin
      .from("bookings")
      .select(
        "id, vendor_id, customer_name, customer_email, customer_phone, service_id, starts_at",
      )
      .eq("id", input.bookingId)
      .maybeSingle();
    if (clientRow?.customer_email) {
      await upsertClientFromBooking(admin, {
        vendorId: clientRow.vendor_id as string,
        email: clientRow.customer_email as string,
        name: (clientRow.customer_name as string) || "",
        phone: (clientRow.customer_phone as string | null) ?? null,
        serviceId: (clientRow.service_id as string | null) ?? null,
        bookingId: clientRow.id as string,
        lastVisitAt: (clientRow.starts_at as string | null) ?? null,
      });
    }
  } catch {
    // CRM rollup is optional. Paid booking still stands.
  }
  return { ok: true as const };
}

export async function fulfillBalance(input: {
  bookingId: string;
  reference: string;
  amountCents: number;
  provider: PaymentProvider;
  expectedCents?: number;
}) {
  const admin = createAdminSupabase();
  const { data: booking } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, status, balance_paid_at, deposit_cents, cancellation_reason, services(price_cents)",
    )
    .eq("id", input.bookingId)
    .maybeSingle();

  if (!booking) {
    const orphan = await recordOrphanPayment({
      provider: input.provider,
      reference: input.reference,
      amountCents: input.amountCents,
      bookingId: input.bookingId,
      metadata: {
        booking_id: input.bookingId,
        kind: "balance",
        reason: "booking_missing",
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
      error: "Booking not found.",
    };
  }
  const existingLookup = await admin
    .from("payments")
    .select("stripe_id, status, fulfillment_status, booking_id, provider, amount_cents")
    .eq("stripe_id", input.reference)
    .maybeSingle();
  if (existingLookup.error) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_AMOUNT_CHECK_ERROR,
    };
  }
  const existingPayment = existingLookup.data;

  if (
    existingPayment &&
    (existingPayment.booking_id !== input.bookingId ||
      existingPayment.provider !== input.provider)
  ) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_IDENTITY_ERROR,
    };
  }

  // Amount verification is mandatory whenever a payment identity may be reused,
  // including first-time balance writes that still have to claim a reference.
  const amountCheck = await assertStoredPaymentAmount(
    admin,
    input.reference,
    input.amountCents,
  );
  if (!amountCheck.ok) {
    return {
      ok: false as const,
      retryable: true as const,
      error: amountCheck.error,
    };
  }

  if (booking.status !== "confirmed") {
    const recorded = await recordPermanentPaymentFailure(admin, input, {
      id: booking.id as string,
      vendor_id: booking.vendor_id as string,
      status: String(booking.status ?? ""),
      cancellation_reason:
        (booking as { cancellation_reason?: string | null }).cancellation_reason ??
        null,
    });
    if (!recorded.ok) {
      return {
        ok: false as const,
        retryable: true as const,
        error: recorded.error,
      };
    }
    return {
      ok: false as const,
      cancelled: cancelledBookingIsClosed({
        status: String(booking.status ?? ""),
        cancellationReason:
          (booking as { cancellation_reason?: string | null }).cancellation_reason ??
          null,
      }),
      unchanged: recorded.unchanged,
      fulfillmentStatus: recorded.fulfillmentStatus,
      error: "This booking cannot take the rest.",
    };
  }

  if (isFulfillmentStatus(existingPayment?.fulfillment_status)) {
    return {
      ok: false as const,
      unchanged: true as const,
      fulfillmentStatus: existingPayment.fulfillment_status,
      error:
        "That time was taken. Contact the professional for a refund if you were charged.",
    };
  }

  if (
    booking.balance_paid_at &&
    existingPayment &&
    existingPayment.status === "paid"
  ) {
    return { ok: true as const };
  }

  const service = booking.services as
    | { price_cents?: number }
    | { price_cents?: number }[]
    | null;
  const pack = Array.isArray(service) ? service[0] : service;
  const restDue = Math.max(
    0,
    Number(pack?.price_cents ?? 0) - Number(booking.deposit_cents ?? 0),
  );
  // Prefer charged amount from Paystack metadata (FX-safe).
  const required =
    typeof input.expectedCents === "number" &&
    Number.isFinite(input.expectedCents) &&
    input.expectedCents > 0
      ? input.expectedCents
      : restDue;

  if (required > 0 && input.amountCents + 2 < required) {
    securityLog(
      "fulfill_balance_underpay",
      {
        bookingId: input.bookingId,
        paid: input.amountCents,
        required,
      },
      "warn",
    );
    const recorded = await recordUnallocatedPayment(admin, input);
    if (!recorded.ok) {
      return {
        ok: false as const,
        retryable: true as const,
        error: recorded.error,
      };
    }
    return {
      ok: false as const,
      unallocated: recorded.fulfillmentStatus === "unallocated",
      unchanged: recorded.unchanged,
      fulfillmentStatus: recorded.fulfillmentStatus,
      error: "Paid amount does not cover the rest.",
    };
  }

  if (!existingPayment) {
    let heldFee = { feeCents: 0, feePercent: 0, netCents: input.amountCents };
    try {
      const { data: vendorPlan } = await admin
        .from("profiles")
        .select("plan_status, plan_expires_at, plan_tier")
        .eq("id", booking.vendor_id)
        .maybeSingle();
      const { calculateHeldFeeCents } = await import("@/lib/held-fee");
      heldFee = calculateHeldFeeCents(input.amountCents, vendorPlan);
    } catch {
      // Fee snapshot is best-effort.
    }

    const paymentRow: Record<string, unknown> = {
      booking_id: input.bookingId,
      stripe_id: input.reference,
      amount_cents: input.amountCents,
      status: "paid",
      provider: input.provider,
      held_fee_cents: heldFee.feeCents,
      held_fee_percent: heldFee.feePercent,
    };

    const { error: payError } = await admin.from("payments").upsert(
      paymentRow,
      { onConflict: "stripe_id" },
    );
    if (payError && /held_fee/i.test(payError.message)) {
      delete paymentRow.held_fee_cents;
      delete paymentRow.held_fee_percent;
      const retry = await admin.from("payments").upsert(paymentRow, {
        onConflict: "stripe_id",
      });
      if (retry.error) {
        if (isPaymentIdentityMismatch(retry.error.message)) {
          return {
            ok: false as const,
            retryable: true as const,
            error: PAYMENT_IDENTITY_ERROR,
          };
        }
        return {
          ok: false as const,
          retryable: true as const,
          error: retry.error.message,
        };
      }
    } else if (payError) {
      if (isPaymentIdentityMismatch(payError.message)) {
        return {
          ok: false as const,
          retryable: true as const,
          error: PAYMENT_IDENTITY_ERROR,
        };
      }
      return {
        ok: false as const,
        retryable: true as const,
        error: payError.message,
      };
    }
  } else if (existingPayment.status === "pending") {
    const pendingUpdate = await admin
      .from("payments")
      .update({ status: "paid" })
      .eq("stripe_id", input.reference)
      .eq("booking_id", input.bookingId)
      .eq("provider", input.provider)
      .eq("amount_cents", input.amountCents)
      .eq("status", "pending")
      .is("fulfillment_status", null);
    if (pendingUpdate.error) {
      if (isPaymentIdentityMismatch(pendingUpdate.error.message)) {
        return {
          ok: false as const,
          retryable: true as const,
          error: PAYMENT_IDENTITY_ERROR,
        };
      }
      return {
        ok: false as const,
        retryable: true as const,
        error: pendingUpdate.error.message,
      };
    }
  } else if (existingPayment.status !== "paid") {
    return {
      ok: false as const,
      retryable: true as const,
      error: "Could not record the balance payment.",
    };
  }

  const recordedLookup = await admin
    .from("payments")
    .select("stripe_id, status, fulfillment_status, booking_id, provider, amount_cents")
    .eq("stripe_id", input.reference)
    .maybeSingle();
  if (recordedLookup.error || !recordedLookup.data) {
    return {
      ok: false as const,
      retryable: true as const,
      error: "Could not record the balance payment.",
    };
  }
  const recordedPayment = recordedLookup.data;
  if (
    recordedPayment.booking_id !== input.bookingId ||
    recordedPayment.provider !== input.provider ||
    Number(recordedPayment.amount_cents) !== Number(input.amountCents)
  ) {
    return {
      ok: false as const,
      retryable: true as const,
      error: PAYMENT_IDENTITY_ERROR,
    };
  }
  if (isFulfillmentStatus(recordedPayment.fulfillment_status)) {
    return {
      ok: false as const,
      unchanged: true as const,
      fulfillmentStatus: recordedPayment.fulfillment_status,
      error:
        "That time was taken. Contact the professional for a refund if you were charged.",
    };
  }
  if (recordedPayment.status !== "paid") {
    return {
      ok: false as const,
      retryable: true as const,
      error: "Could not record the balance payment.",
    };
  }

  if (!booking.balance_paid_at) {
    const { error } = await admin
      .from("bookings")
      .update({ balance_paid_at: new Date().toISOString() })
      .eq("id", input.bookingId)
      .is("balance_paid_at", null);
    if (error) {
      return {
        ok: false as const,
        retryable: true as const,
        error: error.message,
      };
    }
  }

  try {
    const { notifyBalancePaid } = await import("@/lib/booking-mail");
    await notifyBalancePaid(input.bookingId, input.amountCents);
  } catch {
    // Balance payment still stands if mail does not send.
  }

  return { ok: true as const };
}
