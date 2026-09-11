import { grantOnPaidBooking } from "@/lib/client-packages";
import { deleteGoogleEvent } from "@/lib/google-calendar";
import { removeBookingMeeting, syncGoogleEvent } from "@/lib/meeting";
import type { PaymentProvider } from "@/lib/gateways";
import { notifyBooking } from "@/lib/notify";
import { loadProfileSecrets } from "@/lib/profile-secrets";
import { pendingHoldGroup, seriesMemberIds } from "@/lib/series";
import { createAdminSupabase } from "@/lib/supabase/admin";

export { syncGoogleEvent } from "@/lib/meeting";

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
    const { data: booking } = await admin
      .from("bookings")
      .select("id, vendor_id, google_event_id, status, hold_token, series_id")
      .eq("id", input.bookingId)
      .maybeSingle();
    const token = (booking as { hold_token?: string | null } | null)?.hold_token;
    if (token) {
      await admin
        .from("bookings")
        .update({ status: "cancelled" })
        .eq("hold_token", token)
        .eq("status", "pending");
    } else {
      await admin
        .from("bookings")
        .update({ status: "cancelled" })
        .eq("id", input.bookingId)
        .eq("status", "pending");
    }
    if (booking?.google_event_id && booking.status === "confirmed") {
      const secrets = await loadProfileSecrets(booking.vendor_id as string, admin);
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
            eventId: booking.google_event_id as string,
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

  if (
    typeof input.expectedCents === "number" &&
    Number.isFinite(input.expectedCents) &&
    input.expectedCents > 0 &&
    input.amountCents + 2 < input.expectedCents
  ) {
    return { ok: false as const, error: "Paid amount does not cover the deposit." };
  }

  const { data: booking } = await admin
    .from("bookings")
    .select("id, status, hold_token, series_id")
    .eq("id", input.bookingId)
    .maybeSingle();
  const paid = booking
    ? booking
    : (
        await admin
          .from("bookings")
          .select("id, status")
          .eq("id", input.bookingId)
          .maybeSingle()
      ).data;

  if (!paid) return { ok: false as const, error: "Booking not found." };

  const group = await pendingHoldGroup(
    admin,
    input.bookingId,
    (paid as { hold_token?: string | null }).hold_token,
  );
  const ids = [
    ...new Set([
      input.bookingId,
      ...group.map((row) => (row as { id: string }).id),
    ]),
  ];

  for (const id of ids) {
    const { error } = await admin
      .from("bookings")
      .update({ status: "confirmed" })
      .eq("id", id)
      .neq("status", "confirmed");
    if (error) return { ok: false as const, error: error.message };
  }

  const { error: payError } = await admin.from("payments").upsert(
    {
      booking_id: input.bookingId,
      stripe_id: input.reference,
      amount_cents: input.amountCents,
      status: "paid",
      provider: input.provider,
    },
    { onConflict: "stripe_id" },
  );

  if (payError) return { ok: false as const, error: payError.message };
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
  const seriesId = (paid as { series_id?: string | null }).series_id;
  if (seriesId) {
    try {
      const members = await seriesMemberIds(admin, seriesId);
      const stamp = new Date().toISOString();
      for (const member of members) {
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
  if (
    typeof input.expectedCents === "number" &&
    Number.isFinite(input.expectedCents) &&
    input.expectedCents > 0 &&
    input.amountCents + 2 < input.expectedCents
  ) {
    return { ok: false as const, error: "Paid amount does not cover the rest." };
  }
  const { data: booking } = await admin
    .from("bookings")
    .select("id, status, balance_paid_at")
    .eq("id", input.bookingId)
    .maybeSingle();

  if (!booking) return { ok: false as const, error: "Booking not found." };
  if (booking.status !== "confirmed") {
    return { ok: false as const, error: "This booking cannot take the rest." };
  }

  if (!booking.balance_paid_at) {
    const { error } = await admin
      .from("bookings")
      .update({ balance_paid_at: new Date().toISOString() })
      .eq("id", input.bookingId);
    if (error) return { ok: false as const, error: error.message };
  }

  const { error: payError } = await admin.from("payments").upsert(
    {
      booking_id: input.bookingId,
      stripe_id: input.reference,
      amount_cents: input.amountCents,
      status: "paid",
      provider: input.provider,
    },
    { onConflict: "stripe_id" },
  );
  if (payError) return { ok: false as const, error: payError.message };
  return { ok: true as const };
}
