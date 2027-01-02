import { HOLD_COOKIE, holdCookieOptions, holdCookieValue } from "@/lib/booking-access";
import { cookieDomainForApp } from "@/lib/origin";
import { checkRateLimitAsync, clientIp, LIMITS } from "@/lib/security/rate-limit";
import { securityLog } from "@/lib/security/log";
import { escapeIlike } from "@/lib/security/sanitize";
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { DEMO_SLUG } from "@/lib/constants";
import { listVendorSlots } from "@/lib/availability";
import {
  bookingWindowBlocked,
  effectiveBuffer,
  parseSchedulingRules,
  PROFILE_SCHEDULING_SELECT,
  slotListOptions,
} from "@/lib/scheduling-rules";
import { resolveProvider } from "@/lib/gateways";
import { holdUntilIso } from "@/lib/hold";
import { phoneLooksValid } from "@/lib/phone";
import { studioSubaccount } from "@/lib/checkout-paystack";
import { isPeakSlot, resolveDeposit } from "@/lib/deposit-rules";
import { dbErrorMessage } from "@/lib/supabase/errors";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  collectIntake,
  parseIntakeAnswers,
  parseIntakeFields,
} from "@/lib/intake";
import { planHasGrowth } from "@/lib/plan";
import {
  createBookingSeries,
  findSeriesOccurrences,
} from "@/lib/series";
import {
  isRepeating,
  parseRepeatCount,
  parseRepeatKind,
} from "@/lib/series-kind";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Payments are not on yet. Add the Supabase service role key." },
      { status: 503 },
    );
  }

  const checkoutIp = clientIp(request);
  const checkoutLimit = await checkRateLimitAsync(
    `checkout:${checkoutIp}`,
    LIMITS.checkout.limit,
    LIMITS.checkout.windowMs,
  );
  if (!checkoutLimit.ok) {
    securityLog("checkout_rate_limited", { ip: checkoutIp }, "warn");
    return NextResponse.json(
      { error: "Too many checkout attempts. Try again shortly." },
      {
        status: 429,
        headers: { "Retry-After": String(checkoutLimit.retryAfterSec) },
      },
    );
  }

  let body: {
    slug?: string;
    serviceId?: string;
    date?: string;
    start?: string;
    name?: string;
    email?: string;
    phone?: string;
    intake?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const slug = String(body.slug ?? "").trim();
  const serviceId = String(body.serviceId ?? "").trim();
  const dateId = String(body.date ?? "").trim();
  const start = String(body.start ?? "").trim();
  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const phone = String(body.phone ?? "").trim();

  if (slug === DEMO_SLUG) {
    return NextResponse.json(
      { error: "Demo page only. Open your own link to take a deposit." },
      { status: 400 },
    );
  }
  if (!slug || !serviceId || !DATE_RE.test(dateId) || !TIME_RE.test(start)) {
    return NextResponse.json({ error: "Pick a package, day, and time." }, { status: 400 });
  }
  if (name.length < 2) {
    return NextResponse.json({ error: "Add your name." }, { status: 400 });
  }
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Add a real email." }, { status: 400 });
  }
  if (!phoneLooksValid(phone)) {
    return NextResponse.json({ error: "Add a real phone number." }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const profileSelects = [
    `id, display_name, slug, timezone, country, currency, plan_expires_at, plan_status, plan_tier, ${PROFILE_SCHEDULING_SELECT}`,
    `id, display_name, slug, timezone, country, currency, plan_expires_at, plan_status, buffer_min, lead_min`,
    `id, display_name, slug, timezone, country, currency, plan_expires_at, buffer_min, lead_min`,
    `id, display_name, slug, timezone, country, currency`,
  ];
  let profile: Record<string, unknown> | null = null;
  for (const select of profileSelects) {
    const result = await admin
      .from("profiles")
      .select(select)
      .eq("slug", slug)
      .maybeSingle();
    if (result.error || !result.data) continue;
    profile = result.data as unknown as Record<string, unknown>;
    break;
  }

  if (!profile?.id) {
    return NextResponse.json({ error: "Page not found." }, { status: 404 });
  }

  const expiresAt = (profile as { plan_expires_at?: string | null }).plan_expires_at;
  // Free and expired-Pro→Free keep taking deposits (with the matching Held fee %).
  void expiresAt;

  const country = ((profile.country as string) || "NG").toUpperCase();
  const currency = ((profile.currency as string) || "NGN").toUpperCase();
  const provider = resolveProvider(country);
  if (!provider) {
    return NextResponse.json(
      { error: "This page cannot take a deposit right now." },
      { status: 503 },
    );
  }

  const subaccount =
    provider === "paystack"
      ? await studioSubaccount(admin, profile.id as string)
      : null;
  if (provider === "paystack" && !subaccount) {
    return NextResponse.json(
      { error: "This page is not taking deposits until a bank is on file." },
      { status: 403 },
    );
  }

  const serviceSelects = [
    "id, name, duration_min, price_cents, deposit_percent, deposit_short_lead_percent, short_lead_days, deposit_returning_percent, deposit_peak_percent, active, intake_fields, repeat_kind, repeat_count",
    "id, name, duration_min, price_cents, deposit_percent, active, intake_fields, repeat_kind, repeat_count",
    "id, name, duration_min, price_cents, deposit_percent, active, intake_fields",
    "id, name, duration_min, price_cents, deposit_percent, active",
  ];
  let service: Record<string, unknown> | null = null;
  for (const select of serviceSelects) {
    const result = await admin
      .from("services")
      .select(select)
      .eq("id", serviceId)
      .eq("vendor_id", profile.id)
      .maybeSingle();
    if (result.error || !result.data) continue;
    service = result.data as unknown as Record<string, unknown>;
    break;
  }

  if (!service?.active) {
    return NextResponse.json({ error: "That package is not available." }, { status: 400 });
  }

  const intakeFields = parseIntakeFields(
    (service as { intake_fields?: unknown }).intake_fields,
  );
  const collected = collectIntake(intakeFields, parseIntakeAnswers(body.intake));
  if (collected.error) {
    return NextResponse.json({ error: collected.error }, { status: 400 });
  }

  const timezone = (profile.timezone as string) || "Africa/Lagos";
  const durationMin = service.duration_min as number;
  const rules = parseSchedulingRules(profile as Record<string, unknown>);
  if (bookingWindowBlocked(dateId, timezone, rules)) {
    return NextResponse.json(
      { error: "That day is outside the booking window." },
      { status: 400 },
    );
  }
  const slots = await listVendorSlots(
    admin,
    profile.id as string,
    timezone,
    dateId,
    durationMin,
    slotListOptions(rules),
  );

  if (!slots.some((slot) => slot.start === start)) {
    return NextResponse.json(
      { error: "That time was just taken. Pick another." },
      { status: 409 },
    );
  }

  const repeatKind = parseRepeatKind(
    (service as { repeat_kind?: unknown }).repeat_kind,
  );
  const repeatCount = parseRepeatCount(
    (service as { repeat_count?: unknown }).repeat_count,
  );
  const repeating =
    planHasGrowth(profile) && isRepeating(repeatKind, repeatCount);
  const planned = repeating && repeatKind
    ? await findSeriesOccurrences({
        supabase: admin,
        vendorId: profile.id as string,
        timezone,
        dateId,
        start,
        durationMin,
        kind: repeatKind,
        count: repeatCount,
        leadMin: rules.leadMin,
        bufferMin: effectiveBuffer(rules),
        sameDayBooking: rules.sameDayBooking,
      })
    : await findSeriesOccurrences({
        supabase: admin,
        vendorId: profile.id as string,
        timezone,
        dateId,
        start,
        durationMin,
        kind: "weekly",
        count: 1,
        leadMin: rules.leadMin,
        bufferMin: effectiveBuffer(rules),
        sameDayBooking: rules.sameDayBooking,
      });

  if (!planned.ok) {
    return NextResponse.json({ error: planned.error }, { status: 409 });
  }

  const firstStart = new Date(planned.occurrences[0].startsAt);
  const hoursUntilStart =
    (firstStart.getTime() - Date.now()) / (60 * 60 * 1000);

  let isReturning = false;
  const prior = await admin
    .from("bookings")
    .select("id")
    .eq("vendor_id", profile.id)
    .ilike("customer_email", escapeIlike(email))
    .in("status", ["confirmed", "completed"])
    .limit(1)
    .maybeSingle();
  if (!prior.error && prior.data) isReturning = true;

  const resolved = resolveDeposit({
    priceCents: service.price_cents as number,
    depositPercent: service.deposit_percent as number,
    depositShortLeadPercent:
      (service.deposit_short_lead_percent as number | null | undefined) ?? null,
    shortLeadDays: (service.short_lead_days as number | null | undefined) ?? null,
    depositReturningPercent:
      (service.deposit_returning_percent as number | null | undefined) ?? null,
    depositPeakPercent:
      (service.deposit_peak_percent as number | null | undefined) ?? null,
    hoursUntilStart,
    isReturning,
    isPeak: isPeakSlot(firstStart, timezone),
  });
  const unit = resolved.cents;
  const holdUntil = holdUntilIso();
  const holdToken = randomBytes(18).toString("hex");

  let seriesId: string | null = null;
  if (repeating && repeatKind && planned.occurrences.length > 1) {
    const series = await createBookingSeries(admin, {
      vendorId: profile.id as string,
      serviceId: service.id as string,
      email,
      name,
      phone: phone || null,
      kind: repeatKind,
      count: planned.occurrences.length,
    });
    seriesId = series.id;
  }

  const rows = planned.occurrences.map((item) => ({
    vendor_id: profile.id,
    service_id: service!.id,
    customer_name: name,
    customer_email: email,
    customer_phone: phone || null,
    starts_at: item.startsAt,
    ends_at: item.endsAt,
    status: "pending",
    deposit_cents: unit,
    hold_until: holdUntil,
    hold_token: holdToken,
    intake: collected.rows,
    ...(seriesId
      ? { series_id: seriesId, series_index: item.index }
      : {}),
  }));

  let { data: inserted, error: bookingError } = await admin
    .from("bookings")
    .insert(rows)
    .select("id, hold_until, hold_token, starts_at");

  if (bookingError && seriesId) {
    await admin.from("booking_series").delete().eq("id", seriesId);
    return NextResponse.json(
      {
        error:
          "Repeating visits need the series columns in Supabase. The date was not held.",
      },
      { status: 500 },
    );
  }

  if (bookingError) {
    const withoutSeries = rows.map((row) => {
      const next = { ...row } as Record<string, unknown>;
      delete next.series_id;
      delete next.series_index;
      return next;
    });
    const retry = await admin
      .from("bookings")
      .insert(withoutSeries)
      .select("id, hold_until, hold_token, starts_at");
    inserted = retry.data as typeof inserted;
    bookingError = retry.error;
  }

  if (bookingError || !inserted?.[0]) {
    if (seriesId) {
      await admin.from("booking_series").delete().eq("id", seriesId);
    }
    const taken = /bookings_active_no_overlap|exclusion constraint/i.test(
      bookingError?.message ?? "",
    );
    return NextResponse.json(
      {
        error: taken
          ? "That time was just taken. Pick another."
          : (dbErrorMessage(bookingError?.message) ??
            bookingError?.message ??
            "Could not hold the time."),
      },
      { status: taken ? 409 : 500 },
    );
  }

  const first = [...inserted].sort((a, b) =>
    String(a.starts_at ?? "").localeCompare(String(b.starts_at ?? "")),
  )[0];

  if ((first as { hold_token?: string | null }).hold_token !== holdToken) {
    await admin
      .from("bookings")
      .update({ status: "cancelled", cancellation_reason: "checkout_failed" })
      .eq("id", first.id)
      .eq("status", "pending");
    if (seriesId) {
      await admin.from("booking_series").delete().eq("id", seriesId);
    }
    return NextResponse.json(
      {
        error:
          "Checkout holds need supabase/migrations/024_hold_token.sql in the Supabase SQL Editor.",
      },
      { status: 500 },
    );
  }

  const response = NextResponse.json({
    bookingId: first.id,
    holdToken,
    holdUntil:
      (first as { hold_until?: string }).hold_until ?? holdUntil,
    dates: planned.occurrences.map((item) => ({
      date: item.dateId,
      start: item.start,
      when: item.when,
    })),
  });
  const domain = cookieDomainForApp();
  response.cookies.set(HOLD_COOKIE, holdCookieValue(String(first.id), holdToken), {
    ...holdCookieOptions(process.env.NODE_ENV === "production"),
    ...(domain ? { domain } : {}),
  });
  return response;
}
