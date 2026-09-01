import { listGoogleBusyWindows } from "@/lib/google-calendar";
import { planHasGrowth } from "@/lib/plan";
import { busyOnDate, generateSlots, type TimeSlot } from "@/lib/slots";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isGoogleConfigured,
  isServiceRoleConfigured,
} from "@/lib/supabase/config";
import {
  addCalendarDays,
  instantFromZoned,
  weekdayOfDate,
  zonedParts,
} from "@/lib/timezone";

const GOOGLE_BUSY_TTL_MS = 2 * 60 * 1000;
const googleBusyCache = new Map<
  string,
  { at: number; windows: Array<{ startsAt: string; endsAt: string }> }
>();

async function googleBusyForDay(vendorId: string, fromIso: string, toIso: string) {
  if (!isServiceRoleConfigured() || !isGoogleConfigured()) return [];
  const key = `${vendorId}:${fromIso}:${toIso}`;
  const cached = googleBusyCache.get(key);
  if (cached && Date.now() - cached.at < GOOGLE_BUSY_TTL_MS) {
    return cached.windows;
  }
  try {
    const admin = createAdminSupabase();
    const { data } = await admin
      .from("profiles")
      .select(
        "google_refresh_token, google_calendar_id, plan_status, plan_expires_at, plan_tier",
      )
      .eq("id", vendorId)
      .maybeSingle();
    const token = (data?.google_refresh_token as string | null | undefined)?.trim();
    if (!data || !token || !planHasGrowth(data)) {
      googleBusyCache.set(key, { at: Date.now(), windows: [] });
      return [];
    }
    const windows = await listGoogleBusyWindows({
      refreshToken: token,
      calendarId: (data.google_calendar_id as string | null) ?? null,
      timeMin: fromIso,
      timeMax: toIso,
    });
    googleBusyCache.set(key, { at: Date.now(), windows });
    return windows;
  } catch {
    return [];
  }
}

export async function listVendorSlots(
  supabase: {
    from: (table: string) => any;
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => PromiseLike<{
      data: Array<{ starts_at: string; ends_at: string }> | null;
    }>;
  },
  vendorId: string,
  timezone: string,
  dateId: string,
  durationMin: number,
  rules?: {
    leadMin?: number;
    bufferMin?: number;
    exceptBookingId?: string;
    extraWindows?: Array<{ startsAt: string; endsAt: string }>;
    sameDayBooking?: boolean;
  },
): Promise<TimeSlot[]> {
  if (rules?.sameDayBooking === false) {
    const now = zonedParts(new Date(), timezone);
    if (now.dateId === dateId) return [];
  }

  const weekday = weekdayOfDate(dateId, timezone);
  const { data: hoursData } = await supabase
    .from("availability")
    .select("weekday, start_min, end_min")
    .eq("vendor_id", vendorId)
    .eq("weekday", weekday);
  const hours = (hoursData ?? []) as Array<{
    start_min: number;
    end_min: number;
  }>;

  const from = instantFromZoned(dateId, 0, timezone);
  const to = instantFromZoned(addCalendarDays(dateId, 1), 0, timezone);
  const { data: busyRows } = await supabase.rpc("busy_windows_for", {
    p_vendor: vendorId,
    p_from: from.toISOString(),
    p_to: to.toISOString(),
  });

  let windows = (busyRows ?? []).map((row: { starts_at: string; ends_at: string }) => ({
    startsAt: row.starts_at,
    endsAt: row.ends_at,
  }));

  if (rules?.extraWindows?.length) {
    windows = [
      ...windows,
      ...rules.extraWindows.map((row) => ({
        startsAt: row.startsAt,
        endsAt: row.endsAt,
      })),
    ];
  }

  const googleBusy = await googleBusyForDay(vendorId, from.toISOString(), to.toISOString());
  if (googleBusy.length) {
    windows = [...windows, ...googleBusy];
  }

  if (rules?.exceptBookingId) {
    const { data: except } = await supabase
      .from("bookings")
      .select("starts_at, ends_at")
      .eq("id", rules.exceptBookingId)
      .maybeSingle();
    if (except?.starts_at) {
      const stamp = new Date(except.starts_at as string).getTime();
      windows = windows.filter(
        (row: { startsAt: string }) =>
          Math.abs(new Date(row.startsAt).getTime() - stamp) > 1000,
      );
    }
  }

  const busy = busyOnDate(windows, dateId, timezone);

  const now = zonedParts(new Date(), timezone);
  const nowMin = now.dateId === dateId ? now.minutes : undefined;

  return hours.flatMap((row) =>
    generateSlots({
      startMin: row.start_min,
      endMin: row.end_min,
      durationMin,
      busy,
      nowMin,
      leadMin: rules?.leadMin ?? 30,
      bufferMin: rules?.bufferMin ?? 0,
    }),
  );
}
