import { NextRequest, NextResponse } from "next/server";
import { manageTokenLooksValid } from "@/lib/booking-access";
import { listVendorSlots } from "@/lib/availability";
import {
  balanceForBooking,
  reserveClientPackageForBooking,
} from "@/lib/client-packages";
import { notifyBooking } from "@/lib/notify";
import { syncGoogleEvent } from "@/lib/payment-fulfill";
import {
  bookingWindowBlocked,
  parseSchedulingRules,
  PROFILE_SCHEDULING_SELECT,
  slotListOptions,
} from "@/lib/scheduling-rules";import { timeToMinutes } from "@/lib/schedule";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { addCalendarDays, instantFromZoned } from "@/lib/timezone";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Not ready." }, { status: 503 });
  }

  let body: { token?: string; date?: string; start?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const token = String(body.token ?? "").trim();
  const dateId = String(body.date ?? "").trim();
  const start = String(body.start ?? "").trim();
  if (!token) {
    return NextResponse.json({ error: "Missing booking." }, { status: 400 });
  }
  if (!manageTokenLooksValid(token)) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (!DATE_RE.test(dateId) || !TIME_RE.test(start)) {
    return NextResponse.json({ error: "Pick a day and time." }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const full = await admin
    .from("bookings")
    .select(
      "id, vendor_id, service_id, customer_name, customer_email, customer_phone, client_package_id, status",
    )
    .eq("manage_token", token)
    .maybeSingle();
  const origin = full.error
    ? (
        await admin
          .from("bookings")
          .select(
            "id, vendor_id, service_id, customer_name, customer_email, customer_phone, status",
          )
          .eq("manage_token", token)
          .maybeSingle()
      ).data
    : full.data;

  if (!origin?.service_id) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (origin.status !== "confirmed") {
    return NextResponse.json(
      { error: "No sessions left to book." },
      { status: 400 },
    );
  }

  const balance = await balanceForBooking(admin, {
    id: origin.id as string,
    vendor_id: origin.vendor_id as string,
    service_id: (origin.service_id as string) || null,
    customer_email: (origin.customer_email as string) || null,
    client_package_id:
      ((origin as { client_package_id?: string | null }).client_package_id as
        | string
        | null) ?? null,
    status: origin.status as string,
  });
  if (!balance || balance.remaining < 1) {
    return NextResponse.json(
      { error: "No sessions left to book." },
      { status: 400 },
    );
  }

  const { data: profile } = await admin
    .from("profiles")
    .select(`id, slug, timezone, ${PROFILE_SCHEDULING_SELECT}`)
    .eq("id", origin.vendor_id)
    .maybeSingle();
  if (!profile?.slug) {
    return NextResponse.json({ error: "Page not found." }, { status: 404 });
  }

  const { data: service } = await admin    .from("services")
    .select("id, duration_min, active")
    .eq("id", origin.service_id)
    .maybeSingle();
  if (!service?.active) {
    return NextResponse.json(
      { error: "That package is not available." },
      { status: 400 },
    );
  }

  const timezone = (profile.timezone as string) || "Africa/Lagos";
  const rules = parseSchedulingRules(profile as Record<string, unknown>);
  const durationMin = service.duration_min as number;
  if (bookingWindowBlocked(dateId, timezone, rules)) {
    return NextResponse.json(
      { error: "That day is outside the booking window." },
      { status: 400 },
    );
  }
  const slots = await listVendorSlots(
    admin,
    origin.vendor_id as string,
    timezone,
    dateId,
    durationMin,
    slotListOptions(rules),
  );  if (!slots.some((slot) => slot.start === start)) {
    return NextResponse.json(
      { error: "That time was just taken." },
      { status: 409 },
    );
  }

  const startMin = timeToMinutes(start);
  const endMin = startMin + durationMin;
  const startsAt = instantFromZoned(dateId, startMin, timezone);
  const endsAt =
    endMin >= 24 * 60
      ? instantFromZoned(addCalendarDays(dateId, 1), endMin - 24 * 60, timezone)
      : instantFromZoned(dateId, endMin, timezone);

  const { data: booking, error } = await admin
    .from("bookings")
    .insert({
      vendor_id: origin.vendor_id,
      service_id: origin.service_id,
      customer_name: origin.customer_name,
      customer_email: origin.customer_email,
      customer_phone: origin.customer_phone,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      status: "confirmed",
      deposit_cents: 0,
      client_package_id: balance.id,
    })
    .select("id, manage_token")
    .single();

  if (error || !booking) {
    const taken = /bookings_active_no_overlap|exclusion constraint/i.test(
      error?.message ?? "",
    );
    return NextResponse.json(
      {
        error: taken
          ? "That time was just taken."
          : (error?.message ?? "Could not book that session."),
      },
      { status: taken ? 409 : 500 },
    );
  }

  const reserved = await reserveClientPackageForBooking(
    admin,
    booking.id as string,
  );
  if (!reserved.ok) {
    await admin
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("id", booking.id)
      .eq("status", "confirmed");
    const noSessions = /no sessions left/i.test(reserved.error);
    return NextResponse.json(
      {
        error: noSessions
          ? "No sessions left to book."
          : "Could not book that session.",
      },
      { status: noSessions ? 400 : 500 },
    );
  }

  try {
    await syncGoogleEvent(admin, booking.id as string);
  } catch (err) {
    console.error("Google Calendar sync failed", err);
  }
  try {
    await notifyBooking(booking.id as string);
  } catch {
    // Session is booked. Mail can fail without undoing that.
  }

  return NextResponse.json({
    ok: true,
    token: (booking.manage_token as string) || token,
    slug: profile.slug as string,
  });
}
