"use client";

import { useEffect, useState, useTransition } from "react";
import {
  cancelBookingByPro,
  rescheduleBookingByPro,
  setBookingStatus,
} from "@/app/dashboard/actions";
import type { ProTerms } from "@/lib/terms";
import type { TimeSlot } from "@/lib/slots";
import { cn } from "@/lib/utils";

type Day = { id: string; label: string };

const NO_SHOW_OUTCOMES = [
  { value: "forfeit", label: "Deposit forfeited" },
  { value: "waived", label: "Waived" },
  { value: "partial_refund", label: "Partial refund recorded" },
  { value: "rebook", label: "Client will rebook" },
] as const;

export function ProBookingActions({
  row,
  terms,
  slug,
  days,
  durationMin,
  pending,
  setPending,
  setError,
}: {
  row: { id: string };
  terms: ProTerms;
  slug: string;
  days: Day[];
  durationMin: number;
  pending: boolean;
  setPending: (value: boolean) => void;
  setError: (value: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [noShowOpen, setNoShowOpen] = useState(false);
  const [day, setDay] = useState(days[0]?.id ?? "");
  const [slot, setSlot] = useState("");
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    setSlot("");
    if (!open || !day || !durationMin) {
      setSlots([]);
      return;
    }
    let live = true;
    setLoading(true);
    fetch(
      `/api/availability?slug=${encodeURIComponent(slug)}&date=${encodeURIComponent(day)}&duration=${durationMin}&except=${encodeURIComponent(row.id)}`,
    )
      .then((res) => res.json())
      .then((data) => {
        if (!live) return;
        setSlots(Array.isArray(data.slots) ? data.slots : []);
      })
      .catch(() => {
        if (live) setSlots([]);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [open, day, durationMin, row.id, slug]);

  return (
    <div className="mt-4 space-y-2">
      <div className="flex flex-wrap gap-2">
        <form
          action={(formData) => {
            setError(null);
            setPending(true);
            void setBookingStatus(formData).then((result) => {
              setPending(false);
              if (result?.error) setError(result.error);
            });
          }}
          className="min-w-[7rem] flex-1"
        >
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="status" value="completed" />
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 w-full rounded-full bg-paper px-3 text-sm text-void disabled:opacity-40"
          >
            {terms.complete}
          </button>
        </form>
        <button
          type="button"
          onClick={() => {
            setNoShowOpen((value) => !value);
            setOpen(false);
          }}
          disabled={pending}
          className="min-h-11 min-w-[7rem] flex-1 rounded-full border border-line px-3 text-sm disabled:opacity-40"
        >
          {terms.noShow}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen((value) => !value);
            setNoShowOpen(false);
          }}
          className="min-h-11 rounded-full border border-line px-4 text-sm"
        >
          {open ? "Close" : "Move"}
        </button>
        <form
          action={(formData) => {
            setError(null);
            setPending(true);
            void cancelBookingByPro(formData).then((result) => {
              setPending(false);
              if (result?.error) setError(result.error);
            });
          }}
        >
          <input type="hidden" name="id" value={row.id} />
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 rounded-full border border-line px-4 text-sm text-dim hover:text-paper disabled:opacity-40"
          >
            Cancel
          </button>
        </form>
      </div>
      {noShowOpen ? (
        <form
          className="space-y-3 rounded-2xl bg-mist/60 p-3 text-start"
          action={(formData) => {
            setError(null);
            setPending(true);
            startTransition(() => {
              void setBookingStatus(formData).then((result) => {
                setPending(false);
                if (result?.error) setError(result.error);
                else setNoShowOpen(false);
              });
            });
          }}
        >
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="status" value="no_show" />
          <label className="block text-sm text-dim">
            Deposit outcome
            <select
              name="no_show_outcome"
              defaultValue="forfeit"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-void px-3 text-sm text-paper"
            >
              {NO_SHOW_OUTCOMES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-dim">
            Note (optional)
            <input
              name="no_show_note"
              maxLength={400}
              placeholder="Called, no answer"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-void px-3 text-sm text-paper placeholder:text-dim/60"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
          >
            Mark did not show
          </button>
        </form>
      ) : null}
      {open ? (
        <div className="rounded-2xl border border-line bg-void p-3 text-start">
          <p className="text-sm font-medium">Pick a new time</p>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {days.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDay(item.id)}
                className={cn(
                  "shrink-0 rounded-2xl border px-3 py-2 text-sm",
                  item.id === day
                    ? "border-signal bg-signal text-void"
                    : "border-line",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          {loading ? (
            <p className="mt-3 text-sm text-dim">Loading times...</p>
          ) : slots.length === 0 ? (
            <p className="mt-3 text-sm text-dim">No times on this day.</p>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {slots.map((item) => (
                <button
                  key={item.start}
                  type="button"
                  onClick={() => setSlot(item.start)}
                  className={cn(
                    "min-h-11 rounded-2xl border px-1 text-sm",
                    item.start === slot
                      ? "border-signal bg-signal text-void"
                      : "border-line",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          <form
            className="mt-4"
            action={(formData) => {
              if (!day || !slot) {
                setError("Pick a day and time.");
                return;
              }
              setError(null);
              setPending(true);
              void rescheduleBookingByPro(formData).then((result) => {
                setPending(false);
                if (result?.error) setError(result.error);
                else setOpen(false);
              });
            }}
          >
            <input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="date" value={day} />
            <input type="hidden" name="start" value={slot} />
            <button
              type="submit"
              disabled={pending || !day || !slot}
              className="min-h-11 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              Save new time
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
