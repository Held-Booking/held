import { deleteGoogleEvent } from "@/lib/google-calendar";
import { listVendorSlots } from "@/lib/availability";
import { removeBookingMeeting, syncGoogleEvent } from "@/lib/meeting";
import { loadProfileSecrets } from "@/lib/profile-secrets";
import {
  effectiveBuffer,
  parseSchedulingRules,
  sameDayBlocked,
} from "@/lib/scheduling-rules";
import { timeToMinutes } from "@/lib/schedule";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { addCalendarDays, instantFromZoned } from "@/lib/timezone";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export async function cancelVendorBooking(
  admin: ReturnType<typeof createAdminSupabase>,
  bookingId: string,
  vendorId: string,
) {
  const { data: booking } = await admin
    .from("bookings")
    .select("id, status, google_event_id, vendor_id")
    .eq("id", bookingId)
    .maybeSingle();

  if (!booking || booking.vendor_id !== vendorId) {
    return { ok: false as const, error: "Booking not found." };
  }
  if (booking.status !== "confirmed") {
    return { ok: false as const, error: "Only confirmed bookings can be cancelled." };
  }

  const secrets = await loadProfileSecrets(vendorId);
  const { data: profile } = await admin
    .from("profiles")
    .select("google_calendar_id")
    .eq("id", vendorId)
    .maybeSingle();

  await admin
    .from("bookings")
    .update({ status: "cancelled", cancellation_reason: "vendor" })
    .eq("id", bookingId);

  if (secrets.google_refresh_token && booking.google_event_id) {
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
  try {
    await removeBookingMeeting(admin, bookingId);
  } catch {
    // Zoom delete can fail without undoing cancel.
  }

  try {
    const { notifyBookingCancelled } = await import("@/lib/booking-mail");
    await notifyBookingCancelled(bookingId);
  } catch {
    // Cancel still stands if mail does not send.
  }

  return { ok: true as const };
}

export async function rescheduleVendorBooking(
  admin: ReturnType<typeof createAdminSupabase>,
  input: {
    bookingId: string;
    vendorId: string;
    dateId: string;
    start: string;
  },
) {
  if (!DATE_RE.test(input.dateId) || !TIME_RE.test(input.start)) {
    return { ok: false as const, error: "Pick a day and time." };
  }

  const { data: booking } = await admin
    .from("bookings")
    .select("id, vendor_id, service_id, status, starts_at, services(duration_min)")
    .eq("id", input.bookingId)
    .maybeSingle();

  if (!booking || booking.vendor_id !== input.vendorId) {
    return { ok: false as const, error: "Booking not found." };
  }
  if (booking.status !== "confirmed") {
    return { ok: false as const, error: "Only confirmed bookings can move." };
  }

  const previousStartsAt = booking.starts_at as string;

  const { data: profile } = await admin
    .from("profiles")
    .select(
      "timezone, buffer_min, lead_min, travel_buffer_min, same_day_booking, booking_window_days",
    )
    .eq("id", input.vendorId)
    .maybeSingle();

  const timezone = (profile?.timezone as string) || "Africa/Lagos";
  const rules = parseSchedulingRules((profile ?? {}) as Record<string, unknown>);
  if (sameDayBlocked(input.dateId, timezone, rules)) {
    return { ok: false as const, error: "Same-day booking is off for this page." };
  }

  const service = booking.services as
    | { duration_min?: number }
    | { duration_min?: number }[]
    | null;
  const pack = Array.isArray(service) ? service[0] : service;
  const durationMin = pack?.duration_min ?? 60;

  const slots = await listVendorSlots(
    admin,
    input.vendorId,
    timezone,
    input.dateId,
    durationMin,
    {
      leadMin: rules.leadMin,
      bufferMin: effectiveBuffer(rules),
      exceptBookingId: input.bookingId,
      sameDayBooking: rules.sameDayBooking,
    },
  );
  if (!slots.some((slot) => slot.start === input.start)) {
    return { ok: false as const, error: "That time was just taken." };
  }

  const startMin = timeToMinutes(input.start);
  const endMin = startMin + durationMin;
  const startsAt = instantFromZoned(input.dateId, startMin, timezone);
  const endsAt =
    endMin >= 24 * 60
      ? instantFromZoned(addCalendarDays(input.dateId, 1), endMin - 24 * 60, timezone)
      : instantFromZoned(input.dateId, endMin, timezone);

  const { error } = await admin
    .from("bookings")
    .update({
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .eq("id", input.bookingId);

  if (error) {
    return { ok: false as const, error: "Could not save that time." };
  }

  await syncGoogleEvent(admin, input.bookingId);

  try {
    const { notifyBookingRescheduled } = await import("@/lib/booking-mail");
    await notifyBookingRescheduled(input.bookingId, previousStartsAt);
  } catch {
    // Reschedule still stands if mail does not send.
  }

  return { ok: true as const };
}
