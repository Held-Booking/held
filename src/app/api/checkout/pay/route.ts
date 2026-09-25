import { NextRequest, NextResponse } from "next/server";
import { paystackCheckoutUrl, studioSubaccount } from "@/lib/checkout-paystack";
import { resolveProvider } from "@/lib/gateways";
import { holdIsLive } from "@/lib/hold";
import { pendingHoldGroup } from "@/lib/series";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { clientCountryFromRequest, quoteClientCharge } from "@/lib/fx";
import { trustedAppOrigin } from "@/lib/origin";
import { dbErrorMessage } from "@/lib/supabase/errors";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Payments are not on yet." }, { status: 503 });
  }

  let body: { bookingId?: string; holdToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const bookingId = String(body.bookingId ?? "").trim();
  const holdToken = String(body.holdToken ?? "").trim();
  if (!bookingId || !holdToken) {
    return NextResponse.json({ error: "This hold is missing." }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, status, deposit_cents, customer_email, hold_until, hold_token, created_at",
    )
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
    const token = booking.hold_token as string | null;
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
        .eq("id", bookingId)
        .eq("status", "pending");
    }
    return NextResponse.json(
      { error: "This hold ended. Pick the time again." },
      { status: 410 },
    );
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("id, slug, country, currency, plan_expires_at, plan_status, plan_tier")
    .eq("id", booking.vendor_id)
    .maybeSingle();

  if (!profile?.slug) {
    return NextResponse.json({ error: "Page not found." }, { status: 404 });
  }

  const country = ((profile.country as string) || "NG").toUpperCase();
  const currency = ((profile.currency as string) || "NGN").toUpperCase();
  if (resolveProvider(country) !== "paystack") {
    return NextResponse.json(
      { error: "This page cannot take a deposit right now." },
      { status: 503 },
    );
  }

  // Keep Paystack percentage_charge aligned with Free (5%) / Pro (0%) before charge.
  try {
    const { applyHeldFeeToSubaccount } = await import("@/lib/held-fee");
    const synced = await applyHeldFeeToSubaccount(profile.id as string);
    if (synced && "ok" in synced && synced.ok === false) {
      console.error("held_fee_sync_failed", synced.error);
    }
  } catch (error) {
    console.error("held_fee_sync_failed", error);
  }

  const subaccount = await studioSubaccount(admin, profile.id as string);
  if (!subaccount) {
    return NextResponse.json(
      { error: "This page is not taking deposits until a bank is on file." },
      { status: 403 },
    );
  }

  const origin = trustedAppOrigin(request);

  const group = await pendingHoldGroup(
    admin,
    bookingId,
    booking.hold_token as string | null,
  );
  const studioCents = group.reduce(
    (sum, row) => sum + Number((row as { deposit_cents?: number }).deposit_cents ?? 0),
    0,
  );
  const quote = await quoteClientCharge({
    studioCents,
    studioCurrency: currency,
    clientCountry: clientCountryFromRequest(request),
  });

  const tryCharge = (amount: number, chargeCurrency: string, allowHeldFallback: boolean) =>
    paystackCheckoutUrl({
      origin,
      slug: profile.slug as string,
      bookingId,
      vendorId: profile.id as string,
      email: (booking.customer_email as string) || "",
      amount,
      currency: chargeCurrency,
      subaccount,
      allowHeldFallback,
      chargeAmount: amount,
      chargeCurrency,
    });

  try {
    const url = await tryCharge(
      quote.chargeCents,
      quote.charge,
      quote.charge === currency,
    );
    return NextResponse.json({ url });
  } catch (error) {
    if (quote.charge !== currency) {
      try {
        const url = await tryCharge(studioCents, currency, true);
        return NextResponse.json({ url });
      } catch {
        // Use the first error below.
      }
    }
    const message =
      error instanceof Error ? error.message : "Could not start checkout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
