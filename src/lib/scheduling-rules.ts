import { zonedParts } from "@/lib/timezone";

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
