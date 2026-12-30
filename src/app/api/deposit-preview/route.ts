import { NextRequest, NextResponse } from "next/server";
import { DEMO_SLUG } from "@/lib/constants";
import { isPeakSlot, resolveDeposit } from "@/lib/deposit-rules";
import { checkRateLimitAsync, clientIp, LIMITS } from "@/lib/security/rate-limit";
import { escapeIlike } from "@/lib/security/sanitize";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { instantFromZoned } from "@/lib/timezone";
import { timeToMinutes } from "@/lib/schedule";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,47}$/i;

export async function GET(request: NextRequest) {
  const ip = clientIp(request);
  const limited = await checkRateLimitAsync(
    `deposit-preview:${ip}`,
    LIMITS.apiPublic.limit,
    LIMITS.apiPublic.windowMs,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests." },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfterSec) },
      },
    );
  }

  const slug = String(request.nextUrl.searchParams.get("slug") ?? "").trim();
  const email = String(request.nextUrl.searchParams.get("email") ?? "")
    .trim()
    .toLowerCase();
  const serviceId = String(
    request.nextUrl.searchParams.get("serviceId") ?? "",
  ).trim();
  const dateId = String(request.nextUrl.searchParams.get("date") ?? "").trim();
  const start = String(request.nextUrl.searchParams.get("start") ?? "").trim();

  if (
    !SLUG_RE.test(slug) ||
    !serviceId ||
    !DATE_RE.test(dateId) ||
    !TIME_RE.test(start)
  ) {
    return NextResponse.json({ error: "Missing booking details." }, { status: 400 });
  }

  if (slug === DEMO_SLUG || !EMAIL_RE.test(email)) {
    return NextResponse.json({ isReturning: false });
  }

  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({ isReturning: false });
  }

  const admin = createAdminSupabase();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, timezone")
    .eq("slug", slug)
    .maybeSingle();
  if (!profile?.id) {
    return NextResponse.json({ error: "Page not found." }, { status: 404 });
  }

  const { data: service } = await admin
    .from("services")
    .select(
      "id, price_cents, deposit_percent, deposit_short_lead_percent, short_lead_days, deposit_returning_percent, deposit_peak_percent",
    )
    .eq("id", serviceId)
    .eq("vendor_id", profile.id)
    .eq("active", true)
    .maybeSingle();
  if (!service) {
    return NextResponse.json({ error: "Package not found." }, { status: 404 });
  }

  const timezone = (profile.timezone as string) || "Africa/Lagos";
  let hoursUntilStart = 0;
  try {
    const startsAt = instantFromZoned(dateId, timeToMinutes(start), timezone);
    hoursUntilStart = (startsAt.getTime() - Date.now()) / (60 * 60 * 1000);
  } catch {
    return NextResponse.json({ error: "That time is not valid." }, { status: 400 });
  }

  const prior = await admin
    .from("bookings")
    .select("id")
    .eq("vendor_id", profile.id)
    .ilike("customer_email", escapeIlike(email))
    .in("status", ["confirmed", "completed"])
    .limit(1)
    .maybeSingle();
  const isReturning = Boolean(!prior.error && prior.data);

  const startsAt = instantFromZoned(dateId, timeToMinutes(start), timezone);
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
    isPeak: isPeakSlot(startsAt, timezone),
  });

  return NextResponse.json({
    isReturning,
    percent: resolved.percent,
    cents: resolved.cents,
    reason: resolved.reason,
  });
}
