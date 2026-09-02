import { zonedParts, addCalendarDays } from "@/lib/timezone";

export type SchedulingRules = {
  leadMin: number;
  bufferMin: number;
  travelBufferMin: number;
  sameDayBooking: boolean;
  bookingWindowDays: number;
};

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function parseSchedulingRules(profile: Record<string, unknown>): SchedulingRules {
  return {
    leadMin: clamp(Number(profile.lead_min ?? 30), 0, 1440),
    bufferMin: clamp(Number(profile.buffer_min ?? 0), 0, 180),
    travelBufferMin: clamp(Number(profile.travel_buffer_min ?? 0), 0, 120),
    sameDayBooking: profile.same_day_booking !== false,
    bookingWindowDays: clamp(Number(profile.booking_window_days ?? 14), 7, 90),
  };
}

export function effectiveBuffer(rules: SchedulingRules) {
  return rules.bufferMin + rules.travelBufferMin;
}

export function sameDayBlocked(dateId: string, timezone: string, rules: SchedulingRules) {
  if (rules.sameDayBooking) return false;
  return zonedParts(new Date(), timezone).dateId === dateId;
}

/** True when the date is before today or beyond the vendor booking window. */
export function bookingWindowBlocked(
  dateId: string,
  timezone: string,
  rules: SchedulingRules,
) {
  const today = zonedParts(new Date(), timezone).dateId;
  if (dateId < today) return true;
  const lastOpen = addCalendarDays(today, rules.bookingWindowDays);
  return dateId > lastOpen;
}

export function slotListOptions(
  rules: SchedulingRules,
  extra?: {
    exceptBookingId?: string;
    extraWindows?: Array<{ startsAt: string; endsAt: string }>;
  },
) {
  return {
    leadMin: rules.leadMin,
    bufferMin: effectiveBuffer(rules),
    sameDayBooking: rules.sameDayBooking,
    ...extra,
  };
}

export const PROFILE_SCHEDULING_SELECT =
  "buffer_min, lead_min, travel_buffer_min, booking_window_days, same_day_booking";
