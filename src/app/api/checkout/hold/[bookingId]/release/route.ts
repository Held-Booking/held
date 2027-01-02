import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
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
  const { data: booking } = await admin
    .from("bookings")
    .select("id, status, hold_token")
    .eq("id", bookingId)
    .maybeSingle();

  if (!booking || booking.hold_token !== holdToken) {
    return NextResponse.json({ error: "This hold is not valid." }, { status: 404 });
  }
  if (booking.status !== "pending") {
    return NextResponse.json({ ok: true });
  }

  const token = booking.hold_token as string | null;
  if (token) {
    const grouped = await admin
      .from("bookings")
      .update({ status: "cancelled", cancellation_reason: "hold_released" })
      .eq("hold_token", token)
      .eq("status", "pending");
    if (!grouped.error) {
      return NextResponse.json({ ok: true });
    }
  }

  await admin
    .from("bookings")
    .update({ status: "cancelled", cancellation_reason: "hold_released" })
    .eq("id", bookingId)
    .eq("status", "pending");

  return NextResponse.json({ ok: true });
}
