import { fulfillBalance, fulfillPayment } from "@/lib/payment-fulfill";
import { verifyPaystack } from "@/lib/paystack";
import { createAdminSupabase } from "@/lib/supabase/admin";

export function firstQuery(value: string | string[] | undefined) {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

export function bookingIdFromReference(reference: string) {
  const match = /^(?:heldbal_|held_)([0-9a-f]{32})$/i.exec(reference.trim());
  if (!match) return null;
  const hex = match[1].toLowerCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function parsePaystackMetadata(raw: unknown) {
  let obj: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  } else if (raw && typeof raw === "object") {
    obj = raw as Record<string, unknown>;
  }

  const fields = Array.isArray(obj.custom_fields) ? obj.custom_fields : [];
  const fromField = (name: string) => {
    const row = fields.find(
      (item) =>
        item &&
        typeof item === "object" &&
        (item as { variable_name?: string }).variable_name === name,
    ) as { value?: string } | undefined;
    return typeof row?.value === "string" ? row.value : undefined;
  };

  const amountRaw = obj.charge_amount ?? obj.expected_amount;
  const chargeAmount =
    typeof amountRaw === "number"
      ? amountRaw
      : typeof amountRaw === "string"
        ? Number(amountRaw)
        : Number(fromField("charge_amount") ?? "");

  return {
    booking_id:
      (typeof obj.booking_id === "string" && obj.booking_id) ||
      fromField("booking_id"),
    kind: (typeof obj.kind === "string" && obj.kind) || fromField("kind"),
    vendor_id:
      (typeof obj.vendor_id === "string" && obj.vendor_id) ||
      fromField("vendor_id"),
    interval:
      (typeof obj.interval === "string" && obj.interval) || fromField("interval"),
    tier: (typeof obj.tier === "string" && obj.tier) || fromField("tier"),
    charge_currency:
      (typeof obj.charge_currency === "string" && obj.charge_currency) ||
      fromField("charge_currency"),
    charge_amount: Number.isFinite(chargeAmount) ? chargeAmount : undefined,
  };
}

export function paystackBookingMetadata(input: {
  bookingId: string;
  kind: "deposit" | "balance";
  slug: string;
  vendorId: string;
  chargeCurrency?: string;
  chargeAmount?: number;
}) {
  return {
    booking_id: input.bookingId,
    kind: input.kind,
    slug: input.slug,
    vendor_id: input.vendorId,
    charge_currency: input.chargeCurrency,
    charge_amount: input.chargeAmount,
    custom_fields: [
      {
        display_name: "Booking",
        variable_name: "booking_id",
        value: input.bookingId,
      },
      {
        display_name: "Kind",
        variable_name: "kind",
        value: input.kind,
      },
    ],
  };
}

async function verifyPaystackWithRetry(reference: string) {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await verifyPaystack(reference);
    } catch (error) {
      last = error;
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw last instanceof Error ? last : new Error("Paystack verify failed.");
}

async function bookingGroupConfirmed(
  bookingId: string,
  fulfillmentStatus?: string | null,
) {
  const { bookingGroupConfirmed: groupConfirmed } = await import(
    "@/lib/success-view"
  );
  const { recoverableHoldGroup } = await import("@/lib/series");
  const admin = createAdminSupabase();
  const { data: booking } = await admin
    .from("bookings")
    .select("id, status, series_id, hold_token, vendor_id")
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking) return false;

  const members = await recoverableHoldGroup(
    admin,
    bookingId,
    booking.hold_token as string | null,
  );
  return groupConfirmed({
    bookingId,
    vendorId: String(booking.vendor_id ?? ""),
    status: String(booking.status ?? ""),
    seriesStatuses: members.map((row) => String(row.status ?? "")),
    fulfillmentStatus,
  });
}

export async function confirmPaystackReference(reference: string) {
  const admin = createAdminSupabase();
  const { data: existing } = await admin
    .from("payments")
    .select("booking_id, status, fulfillment_status")
    .eq("stripe_id", reference)
    .maybeSingle();

  // A paid row is not proof the booking is confirmed. Recheck booking state,
  // and retry fulfillment when money was collected but the slot is still open.
  if (existing?.booking_id && existing.status === "paid") {
    if (existing.fulfillment_status === "cancelled") {
      return {
        ok: false as const,
        cancelled: true as const,
        bookingId: existing.booking_id as string,
        error: "This booking was cancelled.",
      };
    }
    if (
      existing.fulfillment_status === "refund_pending" ||
      existing.fulfillment_status === "refunded" ||
      existing.fulfillment_status === "resolved"
    ) {
      return {
        ok: false as const,
        unallocated: true as const,
        bookingId: existing.booking_id as string,
        error:
          "That time was taken. Contact the professional for a refund if you were charged.",
      };
    }
    if (
      existing.fulfillment_status !== "unallocated" &&
      (await bookingGroupConfirmed(
        existing.booking_id as string,
        existing.fulfillment_status as string | null,
      ))
    ) {
      return { ok: true as const, bookingId: existing.booking_id as string };
    }
    const { data: current } = await admin
      .from("bookings")
      .select("status")
      .eq("id", existing.booking_id)
      .maybeSingle();
    if (
      current?.status === "cancelled" &&
      (existing.fulfillment_status === "allocated" ||
        existing.fulfillment_status === "cancelled")
    ) {
      return {
        ok: false as const,
        cancelled: true as const,
        bookingId: existing.booking_id as string,
        error: "This booking was cancelled.",
      };
    }
  }

  const tx = await verifyPaystackWithRetry(reference);
  if (tx.status !== "success") {
    return { ok: false as const, error: "processing" };
  }

  const meta = parsePaystackMetadata(tx.metadata);
  const bookingId =
    meta.booking_id || bookingIdFromReference(tx.reference || reference);
  if (!bookingId) {
    return { ok: false as const, error: "processing" };
  }

  const isBalance = meta.kind === "balance" || reference.startsWith("heldbal_");
  const result = isBalance
    ? await fulfillBalance({
        bookingId,
        reference: tx.reference,
        amountCents: tx.amount,
        provider: "paystack",
        expectedCents: meta.charge_amount,
      })
    : await fulfillPayment({
        bookingId,
        reference: tx.reference,
        amountCents: tx.amount,
        provider: "paystack",
        expectedCents: meta.charge_amount,
      });
  if (!result.ok) {
    return { ...result, bookingId };
  }
  const { data: recorded } = await admin
    .from("payments")
    .select("fulfillment_status")
    .eq("stripe_id", reference)
    .maybeSingle();
  if (
    !isBalance &&
    !(await bookingGroupConfirmed(
      bookingId,
      recorded?.fulfillment_status as string | null,
    ))
  ) {
    const { data: current } = await admin
      .from("bookings")
      .select("status, cancellation_reason")
      .eq("id", bookingId)
      .maybeSingle();
    if (current?.status === "cancelled") {
      return {
        ok: false as const,
        cancelled: true as const,
        bookingId,
        error: "This booking was cancelled.",
      };
    }
    return {
      ok: false as const,
      unallocated: true as const,
      bookingId,
      error:
        "That time was taken. Contact the professional for a refund if you were charged.",
    };
  }
  return { ok: true as const, bookingId };
}
