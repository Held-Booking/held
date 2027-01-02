import { NextRequest, NextResponse } from "next/server";
import { manageTokenLooksValid } from "@/lib/booking-access";
import { listVendorSlots } from "@/lib/availability";
import { deleteGoogleEvent } from "@/lib/google-calendar";
import { removeBookingMeeting, syncGoogleEvent } from "@/lib/meeting";
import { loadProfileSecrets } from "@/lib/profile-secrets";
import {
  bookingWindowBlocked,
  parseSchedulingRules,
  PROFILE_SCHEDULING_SELECT,
  slotListOptions,
} from "@/lib/scheduling-rules";
import { timeToMinutes } from "@/lib/schedule";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { addCalendarDays, instantFromZoned } from "@/lib/timezone";
import { cancelRemainingSeries } from "@/lib/series";
import { dbErrorMessage } from "@/lib/supabase/errors";
import { formatWhen } from "@/lib/when";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Not ready." }, { status: 503 });
  }

  let body: { token?: string; action?: string; date?: string; start?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const token = String(body.token ?? "").trim();
  const action = String(body.action ?? "").trim();
  if (!token) return NextResponse.json({ error: "Missing booking." }, { status: 400 });
  if (!manageTokenLooksValid(token)) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const admin = createAdminSupabase();
  const selects = [
    "id, vendor_id, service_id, status, starts_at, ends_at, google_event_id, series_id, services(name, duration_min)",
    "id, vendor_id, service_id, status, starts_at, ends_at, google_event_id, services(name, duration_min)",
  ];
  let booking: Record<string, unknown> | null = null;
  for (const select of selects) {
    const result = await admin
      .from("bookings")
      .select(select)
      .eq("manage_token", token)
      .maybeSingle();
    if (!result.error) {
      booking = result.data as Record<string, unknown> | null;
      break;
    }
  }

  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  if (booking.status !== "confirmed") {
    return NextResponse.json({ error: "This booking cannot be changed." }, { status: 400 });
  }

  const secrets = await loadProfileSecrets(booking.vendor_id as string);
  const { data: profile } = await admin
    .from("profiles")
    .select(`timezone, google_calendar_id, display_name, ${PROFILE_SCHEDULING_SELECT}`)
    .eq("id", booking.vendor_id)
    .maybeSingle();

  const timezone = (profile?.timezone as string) || "Africa/Lagos";
  const rules = parseSchedulingRules((profile ?? {}) as Record<string, unknown>);
  const service = booking.services as
    | { name?: string; duration_min?: number }
    | { name?: string; duration_min?: number }[]
    | null;
  const pack = Array.isArray(service) ? service[0] : service;

  if (action === "cancel") {
    await admin
      .from("bookings")
      .update({ status: "cancelled", cancellation_reason: "customer" })
      .eq("id", booking.id);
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
      await removeBookingMeeting(admin, booking.id as string);
    } catch {
      // Zoom delete can fail without undoing cancel.
    }
    try {
      const { notifyBookingCancelled } = await import("@/lib/booking-mail");
      await notifyBookingCancelled(booking.id as string);
    } catch {
      // Cancel still stands if mail does not send.
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "cancel_series") {
    const seriesId = (booking as { series_id?: string | null }).series_id;
    if (!seriesId) {
      return NextResponse.json({ error: "This is not part of a series." }, { status: 400 });
    }
    const result = await cancelRemainingSeries(
      admin,
      seriesId,
      booking.starts_at as string,
    );
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action !== "reschedule") {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const dateId = String(body.date ?? "");
  const start = String(body.start ?? "");
  if (!DATE_RE.test(dateId) || !TIME_RE.test(start)) {
    return NextResponse.json({ error: "Pick a day and time." }, { status: 400 });
  }

  const durationMin = pack?.duration_min ?? 60;
  if (bookingWindowBlocked(dateId, timezone, rules)) {
    return NextResponse.json(
      { error: "That day is outside the booking window." },
      { status: 400 },
    );
  }
  const slots = await listVendorSlots(
    admin,
    booking.vendor_id as string,
    timezone,
    dateId,
    durationMin,
    slotListOptions(rules, { exceptBookingId: booking.id as string }),
  );
  if (!slots.some((slot) => slot.start === start)) {
    return NextResponse.json({ error: "That time was just taken." }, { status: 409 });
  }

  const startMin = timeToMinutes(start);
  const endMin = startMin + durationMin;
  const startsAt = instantFromZoned(dateId, startMin, timezone);
  const endsAt =
    endMin >= 24 * 60
      ? instantFromZoned(addCalendarDays(dateId, 1), endMin - 24 * 60, timezone)
      : instantFromZoned(dateId, endMin, timezone);

  const previousStartsAt = booking.starts_at as string;

  const { error: moved } = await admin
    .from("bookings")
    .update({
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .eq("id", booking.id);

  if (moved) {
    const taken = /bookings_active_no_overlap|exclusion constraint/i.test(
      moved.message,
    );
    return NextResponse.json(
      {
        error: taken
          ? "That time was just taken."
          : (dbErrorMessage(moved.message) ?? "Could not save that time."),
      },
      { status: taken ? 409 : 500 },
    );
  }

  const calendar = await syncGoogleEvent(admin, booking.id as string);

  try {
    const { notifyBookingRescheduled } = await import("@/lib/booking-mail");
    await notifyBookingRescheduled(booking.id as string, previousStartsAt);
  } catch {
    // Reschedule still stands if mail does not send.
  }

  return NextResponse.json({
    ok: true,
    when: formatWhen(startsAt.toISOString(), timezone),
    calendarError: calendar.ok ? null : calendar.error ?? null,
  });
}
