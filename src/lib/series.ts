import { listVendorSlots } from "@/lib/availability";
import { deleteGoogleEvent } from "@/lib/google-calendar";
import { removeBookingMeeting } from "@/lib/meeting";
import { loadProfileSecrets } from "@/lib/profile-secrets";
import { timeToMinutes } from "@/lib/schedule";
import {
  isRepeating,
  type RepeatKind,
} from "@/lib/series-kind";
import type { createAdminSupabase } from "@/lib/supabase/admin";
import {
  addCalendarDays,
  addCalendarMonths,
  instantFromZoned,
} from "@/lib/timezone";
import { formatWhen } from "@/lib/when";

type Admin = ReturnType<typeof createAdminSupabase>;

export type SeriesOccurrence = {
  dateId: string;
  start: string;
  startsAt: string;
  endsAt: string;
  when: string;
  index: number;
};

type SlotClient = Parameters<typeof listVendorSlots>[0];

export function candidateRepeatDate(
  firstDateId: string,
  kind: RepeatKind,
  step: number,
) {
  if (step <= 0) return firstDateId;
  if (kind === "daily") return addCalendarDays(firstDateId, step);
  if (kind === "weekly") return addCalendarDays(firstDateId, 7 * step);
  if (kind === "biweekly") return addCalendarDays(firstDateId, 14 * step);
  return addCalendarMonths(firstDateId, step);
}

export function rangeFromSlot(
  dateId: string,
  start: string,
  durationMin: number,
  timezone: string,
) {
  const startMin = timeToMinutes(start);
  const endMin = startMin + durationMin;
  const startsAt = instantFromZoned(dateId, startMin, timezone);
  const endsAt =
    endMin >= 24 * 60
      ? instantFromZoned(addCalendarDays(dateId, 1), endMin - 24 * 60, timezone)
      : instantFromZoned(dateId, endMin, timezone);
  return {
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
  };
}

function maxScan(kind: RepeatKind, count: number) {
  if (kind === "daily") return Math.max(count * 4, 90);
  if (kind === "monthly") return Math.max(count * 3, 24);
  return Math.max(count * 4, 52);
}

export async function findSeriesOccurrences(input: {
  supabase: SlotClient;
  vendorId: string;
  timezone: string;
  dateId: string;
  start: string;
  durationMin: number;
  kind: RepeatKind;
  count: number;
  leadMin?: number;
  bufferMin?: number;
  sameDayBooking?: boolean;
}): Promise<
  { ok: true; occurrences: SeriesOccurrence[] } | { ok: false; error: string }
> {
  if (!isRepeating(input.kind, input.count)) {
    const range = rangeFromSlot(
      input.dateId,
      input.start,
      input.durationMin,
      input.timezone,
    );
    return {
      ok: true,
      occurrences: [
        {
          dateId: input.dateId,
          start: input.start,
          startsAt: range.startsAt,
          endsAt: range.endsAt,
          when: formatWhen(range.startsAt, input.timezone),
          index: 1,
        },
      ],
    };
  }

  const extraWindows: Array<{ startsAt: string; endsAt: string }> = [];
  const found: SeriesOccurrence[] = [];
  const scan = maxScan(input.kind, input.count);

  for (let step = 0; step < scan && found.length < input.count; step++) {
    const dateId = candidateRepeatDate(input.dateId, input.kind, step);
    const slots = await listVendorSlots(
      input.supabase,
      input.vendorId,
      input.timezone,
      dateId,
      input.durationMin,
      {
        leadMin: input.leadMin,
        bufferMin: input.bufferMin,
        extraWindows,
        sameDayBooking: input.sameDayBooking,
      },
    );
    if (!slots.some((slot) => slot.start === input.start)) continue;
    const range = rangeFromSlot(
      dateId,
      input.start,
      input.durationMin,
      input.timezone,
    );
    extraWindows.push(range);
    found.push({
      dateId,
      start: input.start,
      startsAt: range.startsAt,
      endsAt: range.endsAt,
      when: formatWhen(range.startsAt, input.timezone),
      index: found.length + 1,
    });
  }

  if (found.length < input.count) {
    return {
      ok: false,
      error: `Could not find ${input.count} open dates at that time. Pick another start.`,
    };
  }
  return { ok: true, occurrences: found };
}

export async function createBookingSeries(
  admin: Admin,
  row: {
    vendorId: string;
    serviceId: string;
    email: string;
    name: string;
    phone: string | null;
    kind: RepeatKind;
    count: number;
  },
) {
  const { data, error } = await admin
    .from("booking_series")
    .insert({
      vendor_id: row.vendorId,
      service_id: row.serviceId,
      customer_email: row.email,
      customer_name: row.name,
      customer_phone: row.phone,
      repeat_kind: row.kind,
      occurrence_count: row.count,
      status: "active",
    })
    .select("id")
    .single();
  if (error || !data?.id) return { id: null as string | null, error };
  return { id: data.id as string, error: null };
}

export async function loadSeriesDates(admin: Admin, seriesId: string, timezone: string) {
  const { data, error } = await admin
    .from("bookings")
    .select("id, starts_at, status, series_index")
    .eq("series_id", seriesId)
    .order("starts_at", { ascending: true });
  if (error) return [];
  return (data ?? []).map((row) => ({
    id: row.id as string,
    startsAt: row.starts_at as string,
    status: row.status as string,
    index: (row.series_index as number | null) ?? 0,
    when: formatWhen(row.starts_at as string, timezone),
  }));
}

async function clearBookingExtras(
  admin: Admin,
  booking: {
    id: string;
    vendor_id: string;
    google_event_id?: string | null;
    status: string;
  },
  tokens?: {
    google_refresh_token?: string | null;
    google_calendar_id?: string | null;
  },
) {
  if (booking.status !== "confirmed" && booking.status !== "pending") return;
  if (tokens?.google_refresh_token && booking.google_event_id) {
    try {
      await deleteGoogleEvent({
        refreshToken: tokens.google_refresh_token as string,
        calendarId: tokens.google_calendar_id as string | null,
        eventId: booking.google_event_id as string,
      });
    } catch {
      // Calendar delete can fail without undoing cancel.
    }
  }
  try {
    await removeBookingMeeting(admin, booking.id);
  } catch {
    // Zoom delete can fail without undoing cancel.
  }
}

export async function cancelRemainingSeries(
  admin: Admin,
  seriesId: string,
  fromIso?: string,
) {
  const from = fromIso ?? new Date().toISOString();
  const { data: rows, error } = await admin
    .from("bookings")
    .select("id, vendor_id, status, google_event_id, starts_at")
    .eq("series_id", seriesId)
    .in("status", ["pending", "confirmed"])
    .gte("starts_at", from);
  if (error) return { error: error.message, count: 0 };

  const vendorId = rows?.[0]?.vendor_id as string | undefined;
  let tokens:
    | {
        google_refresh_token?: string | null;
        google_calendar_id?: string | null;
      }
    | undefined;
  if (vendorId) {
    const secrets = await loadProfileSecrets(vendorId);
    const { data: profile } = await admin
      .from("profiles")
      .select("google_calendar_id")
      .eq("id", vendorId)
      .maybeSingle();
    tokens = {
      google_refresh_token: secrets.google_refresh_token,
      google_calendar_id: (profile?.google_calendar_id as string | null) ?? null,
    };
  }

  const confirmedIds: string[] = [];
  for (const row of rows ?? []) {
    const wasConfirmed = row.status === "confirmed";
    await admin
      .from("bookings")
      .update({ status: "cancelled", cancellation_reason: "series" })
      .eq("id", row.id)
      .in("status", ["pending", "confirmed"]);
    await clearBookingExtras(
      admin,
      {
        id: row.id as string,
        vendor_id: row.vendor_id as string,
        google_event_id: row.google_event_id as string | null,
        status: row.status as string,
      },
      tokens,
    );
    if (wasConfirmed) confirmedIds.push(row.id as string);
  }

  await admin
    .from("booking_series")
    .update({ status: "cancelled" })
    .eq("id", seriesId);

  if (confirmedIds.length) {
    try {
      const { notifyBookingCancelled } = await import("@/lib/booking-mail");
      await Promise.allSettled(
        confirmedIds.map((id) => notifyBookingCancelled(id)),
      );
    } catch {
      // Series cancel still stands if mail does not send.
    }
  }

  return { error: null as string | null, count: rows?.length ?? 0 };
}

export async function pendingHoldGroup(admin: Admin, bookingId: string, holdToken?: string | null) {
  if (holdToken) {
    const { data, error } = await admin
      .from("bookings")
      .select("id, deposit_cents, series_id, status")
      .eq("hold_token", holdToken)
      .eq("status", "pending");
    if (!error && data && data.length > 0) return data;
  }
  const { data: one } = await admin
    .from("bookings")
    .select("id, deposit_cents, series_id, status")
    .eq("id", bookingId)
    .maybeSingle();
  return one ? [one] : [];
}

export type HoldGroupMember = {
  id: string;
  vendor_id: string;
  series_id?: string | null;
  hold_token?: string | null;
  status: string;
  cancellation_reason?: string | null;
};

/**
 * A cancelled booking is recoverable only when it belongs to the same checkout
 * hold, vendor, and series as the paid booking. Unrelated cancelled rows stay out.
 */
export function eligibleRecoverableMembers<T extends HoldGroupMember>(
  primary: T,
  rows: T[],
) {
  const token = String(primary.hold_token ?? "").trim();
  const seriesId = (primary.series_id as string | null) ?? null;
  return rows.filter((row) => {
    if (row.vendor_id !== primary.vendor_id) return false;
    if (!["pending", "cancelled", "confirmed"].includes(row.status)) return false;
    if (
      row.status === "cancelled" &&
      row.cancellation_reason !== "hold_expired" &&
      row.cancellation_reason !== "checkout_expired"
    ) {
      return false;
    }
    if (token) {
      if (String(row.hold_token ?? "").trim() !== token) return false;
    } else if (row.id !== primary.id) {
      return false;
    }
    if (seriesId) return row.series_id === seriesId;
    return !row.series_id;
  });
}

/**
 * Members of one checkout hold, including rows cancelled by expired-hold cleanup.
 * A cancelled booking is eligible only when it shares this hold token, vendor,
 * and series. Unrelated cancelled rows are never included.
 */
export async function recoverableHoldGroup(
  admin: Admin,
  bookingId: string,
  holdToken?: string | null,
) {
  const primarySelect =
    "id, vendor_id, deposit_cents, series_id, status, hold_token, starts_at, ends_at, hold_until, created_at, cancellation_reason";
  const primaryLean =
    "id, vendor_id, deposit_cents, series_id, status, hold_token, starts_at, ends_at, hold_until, created_at";
  const fullPrimary = await admin
    .from("bookings")
    .select(primarySelect)
    .eq("id", bookingId)
    .maybeSingle();
  const primary = fullPrimary.error
    ? (
        await admin
          .from("bookings")
          .select(primaryLean)
          .eq("id", bookingId)
          .maybeSingle()
      ).data
    : fullPrimary.data;
  if (!primary) return [];

  const token = String(holdToken || primary.hold_token || "").trim();
  if (!token) return [primary];

  const fullGroup = await admin
    .from("bookings")
    .select(primarySelect)
    .eq("hold_token", token)
    .eq("vendor_id", primary.vendor_id)
    .in("status", ["pending", "cancelled", "confirmed"]);
  const group = fullGroup.error
    ? await admin
        .from("bookings")
        .select(primaryLean)
        .eq("hold_token", token)
        .eq("vendor_id", primary.vendor_id)
        .in("status", ["pending", "cancelled", "confirmed"])
    : fullGroup;
  const data = group.data;
  const error = group.error;
  if (error || !data?.length) return [primary];

  const eligibleIds = new Set(
    eligibleRecoverableMembers(
      {
        id: primary.id as string,
        vendor_id: primary.vendor_id as string,
        series_id: (primary.series_id as string | null) ?? null,
        hold_token: token,
        status: String(primary.status ?? ""),
        cancellation_reason:
          (primary as { cancellation_reason?: string | null }).cancellation_reason ??
          null,
      },
      data.map((row) => ({
        id: row.id as string,
        vendor_id: row.vendor_id as string,
        series_id: (row.series_id as string | null) ?? null,
        hold_token: (row.hold_token as string | null) ?? null,
        status: String(row.status ?? ""),
        cancellation_reason:
          (row as { cancellation_reason?: string | null }).cancellation_reason ??
          null,
      })),
    ).map((row) => row.id),
  );
  return data.filter((row) => eligibleIds.has(row.id as string));
}

export async function seriesMemberIds(admin: Admin, seriesId: string) {
  const { data, error } = await admin
    .from("bookings")
    .select("id, status")
    .eq("series_id", seriesId);
  if (error) return [];
  return (data ?? []) as Array<{ id: string; status: string }>;
}
