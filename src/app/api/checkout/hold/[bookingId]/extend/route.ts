import { NextRequest, NextResponse } from "next/server";
import { holdIsLive, holdUntilIso } from "@/lib/hold";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { dbErrorMessage } from "@/lib/supabase/errors";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ bookingId: string }> },
) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Not ready." }, { status: 503 });
  }

  const { bookingId } = await context.params;
  let body: { holdToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const holdToken = String(body.holdToken ?? "").trim();
  if (!bookingId || !holdToken) {
    return NextResponse.json({ error: "This hold is missing." }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id, status, hold_until, hold_token, created_at")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingError) {
    return NextResponse.json(
      {
        error:
          dbErrorMessage(bookingError.message) ?? "This hold is not valid.",
      },
      { status: 500 },
    );
  }
  if (!booking || booking.hold_token !== holdToken) {
    return NextResponse.json({ error: "This hold is not valid." }, { status: 404 });
  }
  if (booking.status !== "pending") {
    return NextResponse.json({ error: "This hold is no longer open." }, { status: 409 });
  }
  if (!holdIsLive(booking.hold_until as string | null, booking.created_at as string)) {
    const token = booking.hold_token as string;
    const expired = await admin
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("hold_token", token)
      .eq("status", "pending");
    if (expired.error) {
      await admin
        .from("bookings")
        .update({ status: "cancelled" })
        .eq("id", bookingId)
        .eq("status", "pending");
    }
    return NextResponse.json(
      { error: "This hold ended. Pick the time again." },
      { status: 410 },
    );
  }

  const holdUntil = holdUntilIso();
  const token = booking.hold_token as string;
  let { error } = await admin
    .from("bookings")
    .update({ hold_until: holdUntil })
    .eq("hold_token", token)
    .eq("status", "pending");

  if (error) {
    const retry = await admin
      .from("bookings")
      .update({ hold_until: holdUntil })
      .eq("id", bookingId)
      .eq("status", "pending");
    error = retry.error;
  }

  if (error) {
    return NextResponse.json({ error: "Could not extend this hold." }, { status: 500 });
  }

  return NextResponse.json({ holdUntil });
}
