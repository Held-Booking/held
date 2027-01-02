"use client";

import { useEffect, useRef, useState } from "react";
import { BookBar } from "@/components/booking/BookBar";
import { moneyLabel, type ClientQuote } from "@/lib/fx";
import type { TimeSlot } from "@/lib/slots";
import type { Messages } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n";
import { fill } from "@/lib/i18n";
import { cn, formatMoney } from "@/lib/utils";

type Day = { id: string; label: string };

export function ManageSurface({
  slug,
  token,
  bookingId,
  lang,
  copy,
  vendor,
  packageName,
  when,
  status,
  rest,
  restPaid,
  currency,
  days,
  durationMin,
  location,
  remaining,
  meetingUrl = "",
  seriesIndex = null,
  seriesCount = 0,
  seriesLeft = 0,
  packUsed = null,
  packTotal = null,
  mark = true,
  portal = false,
}: {
  slug: string;
  token: string;
  bookingId: string;
  lang: Locale;
  copy: Messages["manage"];
  vendor: string;
  packageName: string;
  when: string;
  status: string;
  rest: number;
  restPaid: boolean;
  currency: string;
  days: Day[];
  durationMin: number;
  location: string;
  remaining: number;
  meetingUrl?: string;
  seriesIndex?: number | null;
  seriesCount?: number;
  seriesLeft?: number;
  packUsed?: number | null;
  packTotal?: number | null;
  mark?: boolean;
  portal?: boolean;
}) {
  const closed = status !== "confirmed";
  const canBookNext = remaining > 0;
  const [day, setDay] = useState(days[0]?.id ?? "");
  const [slot, setSlot] = useState("");
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [nextDay, setNextDay] = useState(days[0]?.id ?? "");
  const [nextSlot, setNextSlot] = useState("");
  const [nextSlots, setNextSlots] = useState<TimeSlot[]>([]);
  const [nextLoading, setNextLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [quote, setQuote] = useState<ClientQuote | null>(null);
  const nextRequestKey = useRef<string | null>(null);
  const nextRequestSlot = useRef("");

  useEffect(() => {
    let live = true;
    fetch(`/api/client-quote?currency=${encodeURIComponent(currency)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (live && data) setQuote(data as ClientQuote);
      })
      .catch(() => {
        if (live) setQuote(null);
      });
    return () => {
      live = false;
    };
  }, [currency]);

  const priceLabel = (amount: number) =>
    moneyLabel(amount, quote, formatMoney, currency);

  useEffect(() => {
    setSlot("");
    if (!day || closed) {
      setSlots([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(
      `/api/availability?slug=${encodeURIComponent(slug)}&date=${day}&duration=${durationMin}&except=${encodeURIComponent(bookingId)}`,
    )
      .then((res) => res.json())
      .then((data: { slots?: TimeSlot[] }) => {
        if (!cancelled) setSlots(data.slots ?? []);
      })
      .catch(() => {
        if (!cancelled) setSlots([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, day, durationMin, bookingId, closed]);

  useEffect(() => {
    setNextSlot("");
    if (!nextDay || !canBookNext) {
      setNextSlots([]);
      return;
    }
    let cancelled = false;
    setNextLoading(true);
    fetch(
      `/api/availability?slug=${encodeURIComponent(slug)}&date=${nextDay}&duration=${durationMin}`,
    )
      .then((res) => res.json())
      .then((data: { slots?: TimeSlot[] }) => {
        if (!cancelled) setNextSlots(data.slots ?? []);
      })
      .catch(() => {
        if (!cancelled) setNextSlots([]);
      })
      .finally(() => {
        if (!cancelled) setNextLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, nextDay, durationMin, canBookNext]);

  async function run(action: "cancel" | "reschedule" | "cancel_series") {
    if (busy) return;
    if (action === "reschedule" && (!day || !slot)) {
      setError(copy.pickTime);
      return;
    }
    setError(null);
    setNote(null);
    setBusy(true);
    try {
      const res = await fetch("/api/booking/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          action,
          date: day,
          start: slot,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        when?: string;
        calendarError?: string | null;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not update this booking.");
        setBusy(false);
        return;
      }
      if (data.calendarError) {
        setNote(data.calendarError);
      }
      const next = new URL(window.location.href);
      next.searchParams.set("moved", Date.now().toString());
      window.location.assign(next.toString());
    } catch {
      setError("Could not update this booking.");
      setBusy(false);
    }
  }

  async function payRest() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/checkout/balance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error ?? "Could not start payment.");
        setBusy(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Could not start payment.");
      setBusy(false);
    }
  }

  async function bookNext() {
    if (busy || !nextDay || !nextSlot) return;
    setError(null);
    setNote(null);
    setBusy(true);
    const slotKey = `${nextDay}|${nextSlot}`;
    if (!nextRequestKey.current || nextRequestSlot.current !== slotKey) {
      nextRequestKey.current = crypto.randomUUID();
      nextRequestSlot.current = slotKey;
    }
    try {
      const res = await fetch("/api/booking/next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          date: nextDay,
          start: nextSlot,
          idempotencyKey: nextRequestKey.current,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        token?: string;
        slug?: string;
      };
      if (!res.ok || !data.token) {
        setError(data.error ?? "Could not book that session.");
        setBusy(false);
        return;
      }
      window.location.href = `/book/${data.slug ?? slug}/manage/${data.token}`;
    } catch {
      setError("Could not book that session.");
      setBusy(false);
    }
  }

  const remainingLabel =
    remaining === 1
      ? copy.remainingOne
      : fill(copy.remaining, { count: remaining });

  return (
    <main className="relative min-h-dvh bg-void px-4 pb-16 held-below-nav text-center">
      <BookBar lang={lang} mark={mark} yours={portal ? copy.yours : undefined} />
      <div className="mx-auto w-full max-w-md">
        <h1 className="font-display text-3xl sm:text-4xl">{copy.title}</h1>
        <p className="mt-4 font-medium">{vendor}</p>
        <p className="mt-1 text-sm text-dim">{packageName}</p>
        <p className="mt-3 font-display text-2xl">{when}</p>
        {seriesCount > 1 && seriesIndex ? (
          <p className="mt-2 text-sm text-dim">
            {fill(copy.seriesOf, { index: seriesIndex, count: seriesCount })}
          </p>
        ) : null}
        {location ? <p className="mt-2 text-sm text-dim">{location}</p> : null}
        {meetingUrl ? (
          <a
            href={meetingUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex min-h-12 items-center justify-center rounded-full bg-paper px-6 text-sm font-medium text-void"
          >
            {copy.join}
          </a>
        ) : null}
        {packTotal != null && packTotal >= 2 ? (
          <p className="mt-3 text-sm text-dim">
            {fill(copy.packUsed, { used: packUsed ?? 0, total: packTotal })}
          </p>
        ) : null}
        {remaining === 1 ? (
          <p className="mt-1 text-sm font-medium text-signal">{copy.packLast}</p>
        ) : remaining > 0 ? (
          <p className="mt-1 text-sm font-medium text-signal">{remainingLabel}</p>
        ) : packTotal != null && packTotal >= 2 ? (
          <p className="mt-1 text-sm text-dim">{copy.packNone}</p>
        ) : null}

        {closed ? (
          <p className="mt-8 rounded-2xl border border-line bg-void-2 px-4 py-6 text-sm text-dim">
            {status === "cancelled" ? copy.cancelled : copy.done}
          </p>
        ) : (
          <>
            {rest > 0 ? (
              restPaid ? (
                <p className="mt-6 text-sm text-dim">{copy.restPaid}</p>
              ) : (
                <button
                  type="button"
                  onClick={payRest}
                  disabled={busy}
                  className="mt-6 min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
                >
                  {fill(copy.rest, { amount: priceLabel(rest) })}
                </button>
              )
            ) : null}

            <section className="mt-8 text-start">
              <p className="text-sm font-medium">{copy.reschedule}</p>
              {days.length === 0 ? (
                <p className="mt-3 text-sm text-dim">{copy.done}</p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {days.map((item) => {
                    const on = item.id === day;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDay(item.id)}
                        className={cn(
                          "min-h-12 rounded-2xl border px-2 text-sm font-medium",
                          on ? "border-signal bg-signal text-void" : "border-line",
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {loading ? (
                <p className="mt-3 text-sm text-dim">...</p>
              ) : (
                <div className="mt-3 grid max-h-52 grid-cols-3 gap-2 overflow-y-auto">
                  {slots.map((item) => {
                    const on = item.start === slot;
                    return (
                      <button
                        key={item.start}
                        type="button"
                        onClick={() => setSlot(item.start)}
                        className={cn(
                          "min-h-12 rounded-2xl border px-1 text-sm font-medium",
                          on ? "border-signal bg-signal text-void" : "border-line",
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                onClick={() => run("reschedule")}
                disabled={busy || !day || !slot}
                className="mt-4 min-h-12 w-full rounded-full border border-line text-sm disabled:opacity-40"
              >
                {busy ? copy.saving : copy.save}
              </button>
              {!slot ? (
                <p className="mt-2 text-xs text-dim">{copy.pickTime}</p>
              ) : null}
              {error ? (
                <p className="mt-3 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
                  {error}
                </p>
              ) : null}
            </section>

            <button
              type="button"
              onClick={() => run("cancel")}
              disabled={busy}
              className="mt-8 min-h-12 w-full text-sm text-dim hover:text-paper disabled:opacity-40"
            >
              {copy.cancel}
            </button>
            <p className="mt-2 text-xs text-dim">{copy.cancelNote}</p>
            {seriesLeft > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => run("cancel_series")}
                  disabled={busy}
                  className="mt-4 min-h-12 w-full text-sm text-dim hover:text-paper disabled:opacity-40"
                >
                  {copy.cancelSeries}
                </button>
                <p className="mt-2 text-xs text-dim">{copy.cancelSeriesNote}</p>
              </>
            ) : null}
          </>
        )}

        {canBookNext ? (
          <section className="mt-10 text-start">
            <p className="text-sm font-medium">{copy.pickNext}</p>
            <p className="mt-1 text-xs text-dim">{copy.nextHint}</p>
            {days.length === 0 ? (
              <p className="mt-3 text-sm text-dim">{copy.done}</p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {days.map((item) => {
                  const on = item.id === nextDay;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setNextDay(item.id)}
                      className={cn(
                        "min-h-12 rounded-2xl border px-2 text-sm font-medium",
                        on ? "border-signal bg-signal text-void" : "border-line",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
            {nextLoading ? (
              <p className="mt-3 text-sm text-dim">...</p>
            ) : (
              <div className="mt-3 grid max-h-52 grid-cols-3 gap-2 overflow-y-auto">
                {nextSlots.map((item) => {
                  const on = item.start === nextSlot;
                  return (
                    <button
                      key={item.start}
                      type="button"
                      onClick={() => setNextSlot(item.start)}
                      className={cn(
                        "min-h-12 rounded-2xl border px-1 text-sm font-medium",
                        on ? "border-signal bg-signal text-void" : "border-line",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={bookNext}
              disabled={busy || !nextDay || !nextSlot}
              className="mt-4 min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {busy ? copy.bookingNext : copy.bookNext}
            </button>
          </section>
        ) : null}

        {error ? (
          <p className="mt-6 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
            {error}
          </p>
        ) : null}
        {note ? <p className="mt-4 text-sm text-dim">{note}</p> : null}
      </div>
    </main>
  );
}
