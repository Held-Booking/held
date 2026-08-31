"use client";

import { createManualBooking } from "@/app/dashboard/actions";
import { phoneLooksValid } from "@/lib/phone";
import type { TimeSlot } from "@/lib/slots";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

type Pack = {
  id: string;
  name: string;
  durationMin: number;
  repeating?: boolean;
};
type Client = { name: string; email: string; phone: string };

const field =
  "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper placeholder:text-dim/60";

export function ManualBooking({
  slug,
  packages,
  clients,
}: {
  slug: string;
  packages: Pack[];
  clients: Client[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceId, setServiceId] = useState(packages[0]?.id ?? "");
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [depositPaid, setDepositPaid] = useState(true);
  const [notes, setNotes] = useState("");
  const [notify, setNotify] = useState(true);
  const [bookSeries, setBookSeries] = useState(true);

  const selected = packages.find((item) => item.id === serviceId) ?? packages[0];
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    return clients
      .filter(
        (client) =>
          client.name.toLowerCase().includes(q) ||
          client.email.toLowerCase().includes(q) ||
          client.phone.includes(q),
      )
      .slice(0, 6);
  }, [clients, query]);

  useEffect(() => {
    setStart("");
    if (!open || !selected || !date) {
      setSlots([]);
      return;
    }
    let cancelled = false;
    setLoadingSlots(true);
    fetch(
      `/api/availability?slug=${encodeURIComponent(slug)}&date=${date}&duration=${selected.durationMin}`,
    )
      .then((res) => res.json())
      .then((data: { slots?: TimeSlot[] }) => {
        if (!cancelled) setSlots(data.slots ?? []);
      })
      .catch(() => {
        if (!cancelled) setSlots([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, slug, date, selected]);

  function pickClient(client: Client) {
    setName(client.name);
    setEmail(client.email);
    setPhone(client.phone);
    setQuery(client.name);
  }

  function close() {
    setOpen(false);
    setError(null);
  }

  function save() {
    if (pending) return;
    setError(null);
    if (name.trim().length < 2) {
      setError("Add the client’s name.");
      return;
    }
    if (!email.includes("@")) {
      setError("Add a real email.");
      return;
    }
    if (!phoneLooksValid(phone)) {
      setError("Add a real phone number.");
      return;
    }
    if (!selected || !date || !start) {
      setError("Pick a package, day, and time.");
      return;
    }
    startTransition(async () => {
      const result = await createManualBooking({
        name,
        email,
        phone,
        serviceId: selected.id,
        date,
        start,
        depositPaid,
        notes,
        notify: notify && depositPaid,
        bookSeries: Boolean(selected.repeating) && bookSeries,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
      if (result.notice) {
        setError(result.notice);
        return;
      }
      close();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-paper px-5 text-sm font-medium text-void"
      >
        + New Booking (Manual)
      </button>
      {open ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-paper/40 p-3 sm:items-center">
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[1.5rem] border border-line bg-void p-5 shadow-[0_24px_60px_-28px_rgba(7,26,49,0.35)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.24em] text-signal">
                  Manual
                </p>
                <h2 className="mt-1 font-display text-2xl">New booking</h2>
              </div>
              <button
                type="button"
                onClick={close}
                className="min-h-11 rounded-full px-3 text-sm text-dim"
              >
                Close
              </button>
            </div>

            <label className="mt-5 block text-sm text-dim">
              Client
              <input
                value={query || name}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setName(e.target.value);
                }}
                placeholder="Search or type a name"
                className={field}
              />
            </label>
            {matches.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {matches.map((client) => (
                  <li key={`${client.email}-${client.phone}`}>
                    <button
                      type="button"
                      onClick={() => pickClient(client)}
                      className="w-full rounded-xl border border-line bg-void-2 px-3 py-2 text-start text-sm"
                    >
                      <span className="font-medium text-paper">{client.name}</span>
                      <span className="mt-0.5 block text-xs text-dim">
                        {client.email} · {client.phone}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            <label className="mt-3 block text-sm text-dim">
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={field}
              />
            </label>
            <label className="mt-3 block text-sm text-dim">
              Phone
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={field}
              />
            </label>

            <label className="mt-3 block text-sm text-dim">
              Package
              <select
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                className={field}
              >
                {packages.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="mt-3 block text-sm text-dim">
              Date
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={field}
              />
            </label>

            <div className="mt-3">
              <p className="text-sm text-dim">Time</p>
              {loadingSlots ? (
                <p className="mt-2 text-sm text-dim">Loading open times...</p>
              ) : slots.length === 0 ? (
                <p className="mt-2 text-sm text-dim">
                  {date ? "No open times on this day." : "Pick a date first."}
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {slots.map((slot) => (
                    <button
                      key={slot.start}
                      type="button"
                      onClick={() => setStart(slot.start)}
                      className={
                        start === slot.start
                          ? "min-h-11 rounded-xl bg-signal text-sm text-white"
                          : "min-h-11 rounded-xl border border-line text-sm"
                      }
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <label className="mt-4 flex min-h-12 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={depositPaid}
                onChange={(e) => setDepositPaid(e.target.checked)}
                className="h-4 w-4"
              />
              Deposit paid
            </label>
            {selected?.repeating ? (
              <label className="flex min-h-12 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={bookSeries}
                  onChange={(e) => setBookSeries(e.target.checked)}
                  className="h-4 w-4"
                />
                Book the repeating series
              </label>
            ) : null}
            <label className="flex min-h-12 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
                disabled={!depositPaid}
                className="h-4 w-4"
              />
              Send confirmation email and WhatsApp
            </label>
            <label className="mt-2 block text-sm text-dim">
              Notes
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="mt-1.5 w-full rounded-xl border border-line bg-void px-3 py-3 text-base text-paper"
              />
            </label>

            {error ? (
              <p className="mt-3 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
                {error}
              </p>
            ) : null}

            <button
              type="button"
              onClick={save}
              disabled={pending || packages.length === 0}
              className="mt-5 flex min-h-12 w-full items-center justify-center rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {pending ? "Saving..." : "Save booking"}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
