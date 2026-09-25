"use client";

import { useMemo, useState, useTransition } from "react";
import { saveHours, saveRules } from "@/app/dashboard/actions";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import { WEEKDAYS, minutesToTime, timeOptions } from "@/lib/schedule";

type DayState = {
  weekday: number;
  open: boolean;
  start: string;
  end: string;
};

const OPTIONS = timeOptions();

export function HoursEditor({
  initial,
  bufferMin = 0,
  leadMin = 30,
  travelBufferMin = 0,
  bookingWindowDays = 14,
  sameDayBooking = true,
  hideHeader = false,
}: {
  initial: Array<{ weekday: number; startMin: number; endMin: number }>;
  bufferMin?: number;
  leadMin?: number;
  travelBufferMin?: number;
  bookingWindowDays?: number;
  sameDayBooking?: boolean;
  hideHeader?: boolean;
}) {
  const seeded = useMemo<DayState[]>(() => {
    return WEEKDAYS.map((day) => {
      const match = initial.find((row) => row.weekday === day.id);
      return {
        weekday: day.id,
        open: Boolean(match),
        start: match ? minutesToTime(match.startMin) : "09:00",
        end: match ? minutesToTime(match.endMin) : "18:00",
      };
    });
  }, [initial]);

  const [days, setDays] = useState(seeded);
  const [hoursError, setHoursError] = useState<string | null>(null);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [hoursSaved, setHoursSaved] = useState(false);
  const [rulesSaved, setRulesSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function patch(weekday: number, next: Partial<DayState>) {
    setHoursSaved(false);
    setDays((prev) =>
      prev.map((day) => (day.weekday === weekday ? { ...day, ...next } : day)),
    );
  }

  return (
    <div>
      {hideHeader ? null : (
        <DashPageHeader
          title="Availability"
          description="Open days and the hours you actually work. Night, morning, or a short window."
        />
      )}

      {hoursError ? (
        <p className="mt-6 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {hoursError}
        </p>
      ) : null}
      {hoursSaved ? (
        <p className="mt-6 rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm">
          Availability saved.
        </p>
      ) : null}

      <form
        className={`${hideHeader ? "mt-0" : "mt-8"} space-y-2 overflow-hidden rounded-2xl border border-line bg-void p-4 text-start sm:p-5`}
        action={() => {
          setHoursError(null);
          setHoursSaved(false);
          startTransition(async () => {
            const fd = new FormData();
            fd.set("hours", JSON.stringify(days));
            const result = await saveHours(fd);
            if (result?.error) setHoursError(result.error);
            else setHoursSaved(true);
          });
        }}
      >
        {WEEKDAYS.map((meta) => {
          const day = days.find((row) => row.weekday === meta.id)!;
          return (
            <div
              key={meta.id}
              className="min-w-0 rounded-2xl border border-line bg-void-2 px-3 py-3 text-start sm:px-4"
            >
              <div className="flex min-w-0 items-center justify-between gap-2">
                <p className="min-w-0 truncate font-medium">{meta.label}</p>
                <button
                  type="button"
                  onClick={() => patch(meta.id, { open: !day.open })}
                  className={`min-h-10 shrink-0 rounded-full px-3 text-sm sm:px-4 ${
                    day.open
                      ? "bg-signal text-void"
                      : "border border-line text-dim"
                  }`}
                >
                  {day.open ? "Open" : "Closed"}
                </button>
              </div>
              {day.open ? (
                <div className="mt-3 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                  <label className="text-xs text-dim">
                    From
                    <select
                      value={day.start}
                      onChange={(e) => patch(meta.id, { start: e.target.value })}
                      className="mt-1 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper"
                    >
                      {OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-dim">
                    To
                    <select
                      value={day.end}
                      onChange={(e) => patch(meta.id, { end: e.target.value })}
                      className="mt-1 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper"
                    >
                      {OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}
            </div>
          );
        })}
        <button
          type="submit"
          disabled={pending}
          className="mt-4 min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save availability"}
        </button>
      </form>

      {rulesError ? (
        <p className="mt-10 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {rulesError}
        </p>
      ) : null}
      {rulesSaved ? (
        <p className="mt-10 rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm">
          Booking rules saved.
        </p>
      ) : null}

      <form
        className="mt-4 space-y-4 rounded-2xl border border-line bg-void-2 p-4 text-start"
        action={(formData) => {
          setRulesError(null);
          setRulesSaved(false);
          startTransition(async () => {
            const result = await saveRules(formData);
            if (result?.error) setRulesError(result.error);
            else setRulesSaved(true);
          });
        }}
      >
        <h2 className="font-display text-xl lg:text-2xl">Booking rules</h2>
        <label className="block text-sm text-dim">
          Notice (minutes)
          <input
            name="leadMin"
            type="number"
            min={0}
            max={1440}
            step={15}
            defaultValue={leadMin}
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper"
          />
          <span className="mt-1 block text-xs">
            How soon someone can book. 120 means two hours from now.
          </span>
        </label>
        <label className="block text-sm text-dim">
          Gap after each booking (minutes)
          <input
            name="bufferMin"
            type="number"
            min={0}
            max={180}
            step={5}
            defaultValue={bufferMin}
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper"
          />
          <span className="mt-1 block text-xs">
            Cleanup or notes before the next client.
          </span>
        </label>
        <label className="block text-sm text-dim">
          Extra travel gap (minutes)
          <input
            name="travelBufferMin"
            type="number"
            min={0}
            max={120}
            step={5}
            defaultValue={travelBufferMin}
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper"
          />
          <span className="mt-1 block text-xs">
            For mobile work between locations. Adds to the gap above.
          </span>
        </label>
        <label className="block text-sm text-dim">
          How far ahead clients can book (days)
          <input
            name="bookingWindowDays"
            type="number"
            min={7}
            max={90}
            step={1}
            defaultValue={bookingWindowDays}
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper"
          />
        </label>
        <label className="flex items-center gap-3 text-sm text-paper">
          <input
            type="checkbox"
            name="sameDayBooking"
            value="1"
            defaultChecked={sameDayBooking}
            className="size-4 accent-signal"
          />
          Allow same-day booking
        </label>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save rules"}
        </button>
      </form>
    </div>
  );
}
