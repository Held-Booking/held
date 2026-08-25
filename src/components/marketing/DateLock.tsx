"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { DEMO_NAME, DEMO_SLUG, DEMO_TIMEZONE } from "@/lib/constants";
import { depositAmount } from "@/lib/money";
import { WEEKDAYS, upcomingOpenDays } from "@/lib/schedule";
import { weekdayOfDate } from "@/lib/timezone";
import { cn, formatMoney } from "@/lib/utils";

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

const PACKS = [
  { service: "Session", price: 15000 },
  { service: "Consult", price: 8000 },
  { service: "Visit", price: 25000 },
] as const;

function lockSlots(ids: string[]) {
  return ids.map((id, i) => {
    const dayNum = Number(id.slice(8, 10));
    const monthNum = Number(id.slice(5, 7));
    const weekday = weekdayOfDate(id, DEMO_TIMEZONE);
    const dow = WEEKDAYS.find((item) => item.id === weekday)?.label.toUpperCase() ?? "";
    return {
      id,
      dow,
      day: String(dayNum).padStart(2, "0"),
      mon: MONTHS[monthNum - 1] ?? "",
      ...PACKS[i % PACKS.length],
    };
  });
}

export function DateLock({
  days,
  openLabel = "Open",
  packageLabel = "Package",
  dueLabel = "Due now",
  hint = "Select a date. See it held.",
  compact = false,
}: {
  days?: string[];
  openLabel?: string;
  packageLabel?: string;
  dueLabel?: string;
  hint?: string;
  compact?: boolean;
}) {
  const ids =
    days ?? upcomingOpenDays([6, 0], 6, new Date(), DEMO_TIMEZONE).map((day) => day.id);
  const slots = useMemo(() => lockSlots(ids), [ids]);
  const [held, setHeld] = useState(slots[0]?.id ?? "");
  const slot = useMemo(
    () => slots.find((s) => s.id === held) ?? slots[0],
    [held, slots],
  );
  if (!slot) return null;
  const deposit = depositAmount(slot.price, 30);

  return (
    <div className="relative mx-auto w-full max-w-lg">
      <motion.div
        className="held-card relative overflow-hidden rounded-[1.25rem] sm:rounded-[1.75rem]"
      >
        <div className={cn("flex items-center justify-between gap-3 border-b border-line", compact ? "px-3 py-2 sm:px-4 sm:py-2.5" : "px-4 py-3.5 sm:px-5 sm:py-4")}>
          <div className="min-w-0">
            <p className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-signal">
              {DEMO_NAME}
            </p>
            <p className="mt-0.5 truncate text-xs text-dim sm:text-sm">
              /book/{DEMO_SLUG}
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-2 text-xs text-paper">
            <span className="relative flex h-2 w-2">
              <span className="pulse-ring absolute inline-flex h-full w-full rounded-full bg-signal" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-signal" />
            </span>
            {openLabel}
          </span>
        </div>

        <div className={cn("grid grid-cols-3 gap-1.5 sm:gap-2", compact ? "p-2.5 sm:p-3" : "p-3 sm:p-4")}>
          {slots.map((s) => {
            const active = s.id === held;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setHeld(s.id)}
                className={cn(
                  "rounded-xl border px-2 py-2 text-center transition-all duration-300 sm:rounded-2xl sm:px-3 sm:py-3",
                  compact ? "min-h-[2.85rem] sm:min-h-[3.1rem]" : "min-h-[3.6rem] sm:min-h-20",
                  active
                    ? "border-paper bg-paper text-void shadow-[0_10px_24px_rgba(11,29,54,0.16)]"
                    : "border-line bg-void text-paper hover:border-paper/30",
                )}
              >
                <span className="block text-[9px] tracking-widest opacity-70 sm:text-[10px]">
                  {s.dow}
                </span>
                <span className={cn("mt-0.5 block font-sans text-lg font-medium leading-none", compact ? "sm:text-xl" : "sm:text-2xl")}>
                  {s.day}
                </span>
                <span className="mt-0.5 block text-[9px] tracking-widest opacity-70 sm:text-[10px]">
                  {s.mon}
                </span>
              </button>
            );
          })}
        </div>

        <div className={cn(compact ? "px-2.5 pb-2.5 sm:px-4 sm:pb-3" : "px-3 pb-4 sm:px-5 sm:pb-5")}>
          <AnimatePresence mode="wait">
            <motion.div
              key={slot.id}
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={cn(
                "rounded-xl border border-line bg-void sm:rounded-2xl",
                compact ? "p-3" : "p-3.5 sm:p-4",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-dim sm:text-sm">{packageLabel}</p>
                  <p className="mt-0.5 truncate text-base font-medium text-paper sm:text-lg">
                    {slot.service}
                  </p>
                </div>
                <p className="shrink-0 font-sans text-lg font-medium text-paper sm:text-xl">
                  {formatMoney(slot.price, "NGN")}
                </p>
              </div>
              <div className={cn(
                "flex items-center justify-between gap-3 rounded-xl bg-paper text-void",
                compact ? "mt-2.5 px-3 py-2" : "mt-3 px-3 py-2.5 sm:mt-4 sm:px-4 sm:py-3",
              )}>
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] sm:text-xs sm:tracking-[0.16em]">
                  {dueLabel}
                </span>
                <motion.span
                  key={deposit}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="font-sans text-lg font-medium leading-none sm:text-xl"
                >
                  {formatMoney(deposit, "NGN")}
                </motion.span>
              </div>
            </motion.div>
          </AnimatePresence>
          {compact ? null : (
            <p className="mt-2.5 text-center text-xs text-dim sm:mt-3 sm:text-sm">
              {hint}
            </p>
          )}
        </div>
      </motion.div>
    </div>
  );
}
