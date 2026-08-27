"use client";

import { useState, useTransition } from "react";
import { setBookingStatus, cancelSeriesRemaining } from "@/app/dashboard/actions";
import { WhatsAppMark, ZoomMark } from "@/components/brand/ToolMarks";
import { ManualBooking } from "@/components/dashboard/ManualBooking";
import { clientAnchor } from "@/lib/client-anchor";
import type { IntakeAnswer } from "@/lib/intake";
import { formatWhen } from "@/lib/when";

export type BookingRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  when: string;
  startsAt: string;
  packageName: string;
  deposit: string;
  status: string;
  chatUrl: string | null;
  remindUrl: string | null;
  remainingLeft?: number | null;
  packUsed?: number | null;
  packTotal?: number | null;
  clientHref?: string | null;
  intake?: IntakeAnswer[];
  meetingUrl?: string | null;
  seriesId?: string | null;
  seriesIndex?: number | null;
  seriesCount?: number | null;
  seriesPhrase?: string;
};

function statusLabel(status: string) {
  if (status === "no_show") return "Did not show";
  if (status === "completed") return "Complete";
  if (status === "pending") return "On the card page";
  return "Confirmed";
}

function List({
  title,
  rows,
  empty,
  timezone,
  actions,
}: {
  title: string;
  rows: BookingRow[];
  empty: string;
  timezone: string;
  actions?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <section className="mt-10">
      <h2 className="font-display text-xl lg:text-2xl">{title}</h2>
      {error ? (
        <p className="mt-3 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}
      <ul className="mt-4 space-y-2">
        {rows.length === 0 ? (
          <li className="rounded-2xl border border-dashed border-line px-4 py-6 text-sm text-dim">
            {empty}
          </li>
        ) : (
          rows.map((row) => (
            <li
              key={row.id}
              className="rounded-2xl border border-line bg-void-2 p-4 text-start"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-[15px] font-medium leading-snug">
                  {row.clientHref ? (
                    <a href={row.clientHref} className="hover:text-signal">
                      {row.name}
                    </a>
                  ) : (
                    row.name
                  )}
                </p>
                <p className="shrink-0 text-xs uppercase tracking-[0.16em] text-signal">
                  {statusLabel(row.status)}
                </p>
              </div>
              <p className="mt-1 text-sm leading-5 text-dim">
                {row.packageName}
                <span className="px-1.5 text-dim/50">·</span>
                {formatWhen(row.startsAt, timezone)}
              </p>
              {row.seriesCount && row.seriesCount > 1 ? (
                <p className="mt-1 text-sm leading-5 text-dim">
                  {row.seriesPhrase ? `${row.seriesPhrase} · ` : ""}
                  {row.seriesIndex
                    ? `${row.seriesIndex} of ${row.seriesCount}`
                    : `${row.seriesCount} visits`}
                </p>
              ) : null}
              {row.remainingLeft != null && row.packTotal != null ? (
                <p
                  className={
                    row.remainingLeft === 1
                      ? "mt-1 text-sm leading-5 text-signal"
                      : "mt-1 text-sm leading-5 text-dim"
                  }
                >
                  {row.remainingLeft === 1
                    ? `${row.packUsed ?? 0} of ${row.packTotal} used · last session left`
                    : row.remainingLeft === 0
                      ? `${row.packUsed ?? 0} of ${row.packTotal} used · none left to book`
                      : `${row.packUsed ?? 0} of ${row.packTotal} used · ${row.remainingLeft} left to book`}
                </p>
              ) : row.remainingLeft != null ? (
                <p
                  className={
                    row.remainingLeft === 1
                      ? "mt-1 text-sm leading-5 text-signal"
                      : "mt-1 text-sm leading-5 text-dim"
                  }
                >
                  {row.remainingLeft === 1
                    ? "Last session left to book"
                    : `${row.remainingLeft} sessions left to book`}
                </p>
              ) : null}
              {row.email ? (
                <p className="mt-1 break-all text-sm leading-5 text-dim">
                  {row.email}
                </p>
              ) : null}
              {row.intake && row.intake.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {row.intake.map((item, index) => (
                    <li
                      key={item.id || `${item.label}-${index}`}
                      className="text-sm leading-5 text-dim"
                    >
                      <span className="text-paper/80">{item.label}</span>
                      {": "}
                      {item.value}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-3 text-lg font-semibold tabular-nums tracking-tight">
                {row.deposit}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {row.chatUrl ? (
                  <a
                    href={row.chatUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="WhatsApp"
                    title="WhatsApp"
                    className="inline-flex size-11 items-center justify-center overflow-hidden rounded-2xl border border-line bg-void p-2.5"
                  >
                    <WhatsAppMark size={20} />
                  </a>
                ) : null}
                {row.remindUrl ? (
                  <a
                    href={row.remindUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center rounded-2xl border border-line px-3 text-sm"
                  >
                    Remind
                  </a>
                ) : null}
                {row.meetingUrl ? (
                  <a
                    href={row.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Join"
                    title="Join"
                    className="inline-flex size-11 items-center justify-center overflow-hidden rounded-2xl border border-line bg-void p-2.5"
                  >
                    {/zoom\.us/i.test(row.meetingUrl) ? (
                      <ZoomMark size={20} />
                    ) : (
                      <JoinMark />
                    )}
                  </a>
                ) : null}
              </div>
              {actions && row.status === "confirmed" ? (
                <div className="mt-4 flex gap-2">
                  <form
                    action={(formData) => {
                      setError(null);
                      startTransition(async () => {
                        const result = await setBookingStatus(formData);
                        if (result?.error) setError(result.error);
                      });
                    }}
                    className="flex-1"
                  >
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="completed" />
                    <button
                      type="submit"
                      disabled={pending}
                      className="min-h-11 w-full rounded-full bg-paper px-3 text-sm text-void disabled:opacity-40"
                    >
                      Complete
                    </button>
                  </form>
                  <form
                    action={(formData) => {
                      setError(null);
                      startTransition(async () => {
                        const result = await setBookingStatus(formData);
                        if (result?.error) setError(result.error);
                      });
                    }}
                    className="flex-1"
                  >
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="no_show" />
                    <button
                      type="submit"
                      disabled={pending}
                      className="min-h-11 w-full rounded-full border border-line px-3 text-sm disabled:opacity-40"
                    >
                      Did not show
                    </button>
                  </form>
                </div>
              ) : null}
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

export type ClientPackRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  chatUrl?: string | null;
  packs: Array<{
    id: string;
    packageName: string;
    used: number;
    reserved: number;
    remaining: number;
    total: number;
    last: boolean;
  }>;
};

function ClientsList({ rows }: { rows: ClientPackRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="font-display text-xl lg:text-2xl">Clients</h2>
      <p className="mt-1 text-sm text-dim">
        Prepaid packs. Last session left is marked so you can ask them back.
      </p>
      <ul className="mt-4 space-y-2">
        {rows.map((row) => (
          <li
            key={row.id}
            id={clientAnchor(row.email || row.id)}
            className="scroll-mt-24 rounded-2xl border border-line bg-void-2 p-4 text-start"
          >
            <p className="text-[15px] font-medium leading-snug">{row.name}</p>
            {row.email ? (
              <p className="mt-1 break-all text-sm leading-5 text-dim">{row.email}</p>
            ) : null}
            {row.phone ? (
              <p className="mt-1 text-sm leading-5 text-dim">{row.phone}</p>
            ) : null}
            {row.chatUrl ? (
              <a
                href={row.chatUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp"
                title="WhatsApp"
                className="mt-2 inline-flex size-11 items-center justify-center overflow-hidden rounded-2xl border border-line bg-void p-2.5"
              >
                <WhatsAppMark size={20} />
              </a>
            ) : null}
            <ul className="mt-3 space-y-2">
              {row.packs.map((pack) => (
                <li key={pack.id} className="text-sm leading-5">
                  <span className="text-paper">{pack.packageName}</span>
                  <span className="px-1.5 text-dim/50">·</span>
                  <span className="text-dim">
                    {pack.used} of {pack.total} used
                    {pack.reserved > 0 ? ` · ${pack.reserved} held` : ""}
                    {pack.remaining > 0 ? ` · ${pack.remaining} left` : ""}
                  </span>
                  {pack.last ? (
                    <span className="mt-0.5 block text-signal">Last session left</span>
                  ) : pack.remaining === 0 ? (
                    <span className="mt-0.5 block text-dim">No sessions left to book</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type SeriesRow = {
  id: string;
  name: string;
  email: string;
  packageName: string;
  phrase: string;
  left: number;
  total: number;
  nextWhen: string;
};

function SeriesList({ rows }: { rows: SeriesRow[]; timezone: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (rows.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="font-display text-xl lg:text-2xl">Repeating</h2>
      {error ? (
        <p className="mt-3 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}
      <ul className="mt-4 space-y-2">
        {rows.map((row) => (
          <li
            key={row.id}
            className="rounded-2xl border border-line bg-void-2 p-4 text-start"
          >
            <p className="text-[15px] font-medium leading-snug">{row.name}</p>
            <p className="mt-1 text-sm leading-5 text-dim">
              {row.packageName}
              <span className="px-1.5 text-dim/50">·</span>
              {row.phrase}
              <span className="px-1.5 text-dim/50">·</span>
              {row.left} of {row.total} left
            </p>
            <p className="mt-1 text-sm leading-5 text-dim">Next {row.nextWhen}</p>
            {row.email ? (
              <p className="mt-1 break-all text-sm leading-5 text-dim">{row.email}</p>
            ) : null}
            {row.left > 0 ? (
              <form
                className="mt-4"
                action={(formData) => {
                  setError(null);
                  startTransition(async () => {
                    const result = await cancelSeriesRemaining(formData);
                    if (result?.error) setError(result.error);
                  });
                }}
              >
                <input type="hidden" name="id" value={row.id} />
                <button
                  type="submit"
                  disabled={pending}
                  className="min-h-11 rounded-full border border-line px-4 text-sm disabled:opacity-40"
                >
                  Cancel remaining
                </button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BookingsBoard({
  upcoming,
  pending,
  past,
  series,
  clientPacks,
  timezone,
  slug,
  packages,
  clients,
}: {
  upcoming: BookingRow[];
  pending: BookingRow[];
  past: BookingRow[];
  series: SeriesRow[];
  clientPacks: ClientPackRow[];
  timezone: string;
  currency?: string;
  slug: string;
  packages: Array<{
    id: string;
    name: string;
    durationMin: number;
    repeating?: boolean;
  }>;
  clients: Array<{ name: string; email: string; phone: string }>;
}) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.32em] text-signal">
        bookings
      </p>
      <h1 className="mt-3 font-display text-3xl sm:text-4xl">Bookings</h1>
      <p className="mx-auto mt-3 max-w-lg text-sm text-dim md:mx-0">
        Confirmed means the deposit landed. Add a phone or in-person booking here.
        Complete or mark a no show after the slot.
      </p>
      <ManualBooking slug={slug} packages={packages} clients={clients} />
      <ClientsList rows={clientPacks} />
      <SeriesList rows={series} timezone={timezone} />
      <List
        title="Upcoming"
        rows={upcoming}
        empty="No upcoming bookings."
        timezone={timezone}
        actions
      />
      <List
        title="Still paying"
        rows={pending}
        empty="No one is on the card page."
        timezone={timezone}
      />
      <List
        title="Past"
        rows={past}
        empty="No past bookings yet."
        timezone={timezone}
        actions
      />
    </div>
  );
}

function JoinMark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <rect x="3.5" y="6" width="11" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M14.5 10.2 20 7.5v9l-5.5-2.7Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
