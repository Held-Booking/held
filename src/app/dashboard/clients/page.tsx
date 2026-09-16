import type { Metadata } from "next";
import Link from "next/link";
import { ClientNotesForm } from "@/components/dashboard/ClientNotesForm";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import { requireVendor } from "@/lib/supabase/vendor";
import { formatMoney } from "@/lib/utils";
import { formatWhen } from "@/lib/when";

export const metadata: Metadata = { title: "Clients" };
export const dynamic = "force-dynamic";

type ClientListRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  notes: string;
  lastVisitAt: string | null;
  preferredName: string | null;
  balanceOwedCents: number;
};

export default async function ClientsPage() {
  const { supabase, user, profile } = await requireVendor();
  const currency = (profile.currency as string) || "NGN";
  const timezone = (profile.timezone as string) || "Africa/Lagos";

  const { data: clientRows, error } = await supabase
    .from("clients")
    .select(
      "id, name, email, phone, notes, last_visit_at, preferred_service_id, services:preferred_service_id(name)",
    )
    .eq("vendor_id", user.id)
    .order("last_visit_at", { ascending: false, nullsFirst: false })
    .limit(200);

  const list: ClientListRow[] = [];
  if (!error && clientRows) {
    for (const row of clientRows) {
      const email = ((row.email as string) || "").toLowerCase();
      let balanceOwedCents = 0;
      if (email) {
        const { data: open } = await supabase
          .from("bookings")
          .select("deposit_cents, balance_paid_at, services(price_cents)")
          .eq("vendor_id", user.id)
          .eq("customer_email", email)
          .eq("status", "confirmed")
          .is("balance_paid_at", null);
        for (const booking of open ?? []) {
          const service = booking.services as
            | { price_cents?: number }
            | { price_cents?: number }[]
            | null;
          const pack = Array.isArray(service) ? service[0] : service;
          const price = Number(pack?.price_cents ?? 0) || 0;
          const deposit = Number(booking.deposit_cents ?? 0) || 0;
          balanceOwedCents += Math.max(0, price - deposit);
        }
      }
      const preferred = row.services as
        | { name?: string }
        | { name?: string }[]
        | null;
      const preferredPack = Array.isArray(preferred) ? preferred[0] : preferred;
      list.push({
        id: row.id as string,
        name: (row.name as string) || email,
        email,
        phone: (row.phone as string | null) ?? null,
        notes: (row.notes as string) || "",
        lastVisitAt: (row.last_visit_at as string | null) ?? null,
        preferredName: preferredPack?.name || null,
        balanceOwedCents,
      });
    }
  }

  return (
    <div>
      <DashPageHeader
        title="Clients"
        description="People who have booked you. Last visit, preferred package, and balance still owed."
      />
      {error ? (
        <p className="mt-8 rounded-2xl bg-mist/70 px-4 py-6 text-sm text-dim">
          Client list unlocks after the latest Held update is applied to your
          database. Bookings still work as usual.
        </p>
      ) : list.length === 0 ? (
        <p className="mt-8 rounded-2xl bg-mist/70 px-4 py-6 text-sm text-dim">
          No clients yet. After the first paid booking, people appear here.
        </p>
      ) : (
        <ul className="mt-8 space-y-3">
          {list.map((item) => (
            <li
              key={item.id}
              className="rounded-2xl bg-mist/70 px-4 py-4 text-start sm:px-5"
            >
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-base font-medium text-paper">{item.name}</p>
                  <p className="mt-1 break-all text-sm text-dim">{item.email}</p>
                  {item.phone ? (
                    <p className="mt-0.5 text-sm text-dim">{item.phone}</p>
                  ) : null}
                </div>
                <div className="shrink-0 text-sm text-dim sm:text-end">
                  {item.lastVisitAt ? (
                    <p>Last · {formatWhen(item.lastVisitAt, timezone)}</p>
                  ) : (
                    <p>No visit yet</p>
                  )}
                  {item.preferredName ? (
                    <p className="mt-1">Prefers · {item.preferredName}</p>
                  ) : null}
                  {item.balanceOwedCents > 0 ? (
                    <p className="mt-1 text-paper">
                      Balance ·{" "}
                      {formatMoney(item.balanceOwedCents / 100, currency)}
                    </p>
                  ) : null}
                </div>
              </div>
              <ClientNotesForm id={item.id} notes={item.notes} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-8 text-sm text-dim">
        Need the booking board?{" "}
        <Link href="/dashboard/bookings" className="text-signal hover:underline">
          Open bookings
        </Link>
        .
      </p>
    </div>
  );
}
