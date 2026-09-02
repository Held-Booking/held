import { NextRequest, NextResponse } from "next/server";
import { DEMO_SLUG } from "@/lib/constants";
import { listVendorSlots } from "@/lib/availability";
import {
  effectiveBuffer,
  parseSchedulingRules,
  PROFILE_SCHEDULING_SELECT,
  slotListOptions,
} from "@/lib/scheduling-rules";
import { generateSlots } from "@/lib/slots";
import { depositCents } from "@/lib/money";
import { planHasGrowth, planIsLive } from "@/lib/plan";
import {
  candidateRepeatDate,
  findSeriesOccurrences,
  rangeFromSlot,
} from "@/lib/series";
import {
  isRepeating,
  parseRepeatCount,
  parseRepeatKind,
} from "@/lib/series-kind";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { weekdayOfDate, zonedParts } from "@/lib/timezone";
import { formatWhen } from "@/lib/when";
import { DEMO_HOURS, DEMO_TIMEZONE, demoVendorPage } from "@/lib/vendor-page";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export async function GET(request: NextRequest) {
  const slug = String(request.nextUrl.searchParams.get("slug") ?? "").trim();
  const serviceId = String(request.nextUrl.searchParams.get("serviceId") ?? "").trim();
  const dateId = String(request.nextUrl.searchParams.get("date") ?? "").trim();
  const start = String(request.nextUrl.searchParams.get("start") ?? "").trim();

  if (!slug || !serviceId || !DATE_RE.test(dateId) || !TIME_RE.test(start)) {
    return NextResponse.json({ error: "Pick a package, day, and time." }, { status: 400 });
  }

  if (slug === DEMO_SLUG) {
    const page = demoVendorPage();
    const service = page.packages.find((item) => item.id === serviceId);
    if (!service) {
      return NextResponse.json({ error: "That package is not available." }, { status: 400 });
    }
    const kind = service.repeatKind;
    const count = service.repeatCount;
    if (!isRepeating(kind, count) || !kind) {
      return NextResponse.json({ dates: [], count: 1, repeating: false });
    }
    const dates = demoSeriesDates(
      dateId,
      start,
      service.durationMin,
      kind,
      count,
    );
    if (dates.length < count) {
      return NextResponse.json(
        { error: `Could not find ${count} open dates at that time. Pick another start.` },
        { status: 409 },
      );
    }
    const unit = depositCents(service.price, service.depositPercent);
    return NextResponse.json({
      repeating: true,
      count,
      kind,
      dates,
      depositCents: unit * count,
      restCents: Math.max(0, Math.round(service.price * 100) * count - unit * count),
    });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ dates: [], count: 1, repeating: false });
  }

  const supabase = isServiceRoleConfigured()
    ? createAdminSupabase()
    : await createServerSupabase();

  let { data: profile } = await supabase
    .from("profiles")
    .select(`id, timezone, plan_expires_at, plan_status, plan_tier, ${PROFILE_SCHEDULING_SELECT}`)
    .eq("slug", slug)
    .maybeSingle();
  if (!profile) {
    const withStatus = await supabase
      .from("profiles")
      .select("id, timezone, buffer_min, lead_min, plan_expires_at, plan_status")
      .eq("slug", slug)
      .maybeSingle();
    profile = withStatus.data as typeof profile;
  }
  if (!profile) {
    const withPlan = await supabase
      .from("profiles")
      .select("id, timezone, buffer_min, lead_min, plan_expires_at")
      .eq("slug", slug)
      .maybeSingle();
    profile = withPlan.data as typeof profile;
  }
  if (!profile) {
    const retry = await supabase
      .from("profiles")
      .select("id, timezone")
      .eq("slug", slug)
      .maybeSingle();
    profile = retry.data as typeof profile;
  }
  if (!profile?.id) {
    return NextResponse.json({ error: "Page not found." }, { status: 404 });
  }
  const expiresAt = (profile as { plan_expires_at?: string | null }).plan_expires_at;
  if ("plan_expires_at" in (profile as object) && !planIsLive(expiresAt)) {
    return NextResponse.json(
      { error: "This page is paused. The professional needs to renew Held." },
      { status: 403 },
    );
  }

  let { data: service } = await supabase
    .from("services")
    .select(
      "id, duration_min, price_cents, deposit_percent, active, repeat_kind, repeat_count",
    )
    .eq("id", serviceId)
    .eq("vendor_id", profile.id)
    .maybeSingle();
  if (!service) {
    const retry = await supabase
      .from("services")
      .select("id, duration_min, price_cents, deposit_percent, active")
      .eq("id", serviceId)
      .eq("vendor_id", profile.id)
      .maybeSingle();
    service = retry.data as typeof service;
  }
  if (!service?.active) {
    return NextResponse.json({ error: "That package is not available." }, { status: 400 });
  }

  const kind = parseRepeatKind((service as { repeat_kind?: unknown }).repeat_kind);
  const count = parseRepeatCount((service as { repeat_count?: unknown }).repeat_count);
  if (!planHasGrowth(profile) || !isRepeating(kind, count) || !kind) {
    return NextResponse.json({ dates: [], count: 1, repeating: false });
  }

  const timezone = (profile.timezone as string) || "Africa/Lagos";
  const durationMin = service.duration_min as number;
  const rules = parseSchedulingRules(profile as Record<string, unknown>);
  const slotOpts = slotListOptions(rules);
  const firstSlots = await listVendorSlots(
    supabase,
    profile.id as string,
    timezone,
    dateId,
    durationMin,
    slotOpts,
  );
  if (!firstSlots.some((slot) => slot.start === start)) {
    return NextResponse.json(
      { error: "That time was just taken. Pick another." },
      { status: 409 },
    );
  }

  const planned = await findSeriesOccurrences({
    supabase,
    vendorId: profile.id as string,
    timezone,
    dateId,
    start,
    durationMin,
    kind,
    count,
    leadMin: rules.leadMin,
    bufferMin: effectiveBuffer(rules),
    sameDayBooking: rules.sameDayBooking,
  });
  if (!planned.ok) {
    return NextResponse.json({ error: planned.error }, { status: 409 });
  }

  const unit = depositCents(
    (service.price_cents as number) / 100,
    service.deposit_percent as number,
  );
  return NextResponse.json({
    repeating: true,
    count: planned.occurrences.length,
    kind,
    dates: planned.occurrences.map((item) => ({
      date: item.dateId,
      start: item.start,
      when: item.when,
    })),
    depositCents: unit * planned.occurrences.length,
    restCents: Math.max(
      0,
      (service.price_cents as number) * planned.occurrences.length - unit * planned.occurrences.length,
    ),
  });
}

function demoSeriesDates(
  firstDateId: string,
  start: string,
  durationMin: number,
  kind: NonNullable<ReturnType<typeof parseRepeatKind>>,
  count: number,
) {
  const dates: Array<{ date: string; start: string; when: string }> = [];
  const scan = kind === "daily" ? 90 : kind === "monthly" ? 24 : 52;
  for (let step = 0; step < scan && dates.length < count; step++) {
    const dateId = candidateRepeatDate(firstDateId, kind, step);
    const weekday = weekdayOfDate(dateId, DEMO_TIMEZONE);
    const now = zonedParts(new Date(), DEMO_TIMEZONE);
    const nowMin = now.dateId === dateId ? now.minutes : undefined;
    const slots = DEMO_HOURS.filter((row) => row.weekday === weekday).flatMap(
      (row) =>
        generateSlots({
          startMin: row.startMin,
          endMin: row.endMin,
          durationMin,
          nowMin,
        }),
    );
    if (!slots.some((slot) => slot.start === start)) continue;
    const range = rangeFromSlot(dateId, start, durationMin, DEMO_TIMEZONE);
    dates.push({
      date: dateId,
      start,
      when: formatWhen(range.startsAt, DEMO_TIMEZONE),
    });
  }
  return dates;
}
