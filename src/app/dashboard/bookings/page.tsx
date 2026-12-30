import type { Metadata } from "next";
import { BookingsBoard, type BookingRow, type ClientPackRow, type SeriesRow } from "@/components/dashboard/BookingsBoard";
import { clientAnchor } from "@/lib/client-anchor";
import { nearComplete, remainingSessions } from "@/lib/client-packages";
import { parseStoredIntake } from "@/lib/intake";
import { publicAppUrl } from "@/lib/origin";
import { planHasGrowth } from "@/lib/plan";
import { repeatPhrase, parseRepeatKind } from "@/lib/series-kind";
import { proTerms } from "@/lib/terms";
import { upcomingOpenDays } from "@/lib/schedule";
import { nowMs } from "@/lib/now";
import { requireVendor } from "@/lib/supabase/vendor";
import { formatMoney } from "@/lib/utils";
import { formatWhen } from "@/lib/when";
import { whatsappUrl } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Bookings" };
export const dynamic = "force-dynamic";

export default async function BookingsPage() {
  const { supabase, user, profile } = await requireVendor();
  const timezone = (profile.timezone as string) || "UTC";
  const currency = (profile.currency as string) || "NGN";
  const country = (profile.country as string) || "NG";
  const selects = [
    "id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, status, client_package_id, intake, meeting_url, series_id, series_index, service_id, services(name, duration_min)",
    "id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, status, client_package_id, intake, meeting_url, services(name, duration_min)",
    "id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, status, client_package_id, intake, services(name)",
    "id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, status, client_package_id, services(name)",
    "id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, status, services(name)",
  ];
  // Cap history so the board stays snappy for busy pros.
  const historyFrom = new Date();
  historyFrom.setUTCDate(historyFrom.getUTCDate() - 60);

  async function loadBookings() {
    for (const select of selects) {
      const result = await supabase
        .from("bookings")
        .select(select)
        .eq("vendor_id", user.id)
        .gte("starts_at", historyFrom.toISOString())
        .order("starts_at", { ascending: true })
        .limit(400);
      if (!result.error) {
        return (result.data ?? []) as unknown as Array<Record<string, unknown>>;
      }
    }
    return [] as Array<Record<string, unknown>>;
  }

  async function loadPacks() {
    const packSelects = [
      "id, service_id, customer_email, customer_name, customer_phone, total_sessions, used_sessions, status",
      "id, service_id, customer_email, total_sessions, used_sessions, status",
      "id, total_sessions, used_sessions",
    ];
    for (const select of packSelects) {
      const result = await supabase
        .from("client_packages")
        .select(select)
        .eq("vendor_id", user.id)
        .limit(200);
      if (!result.error) {
        return (result.data ?? []) as unknown as Array<Record<string, unknown>>;
      }
    }
    return [] as Array<Record<string, unknown>>;
  }

  const [data, packs] = await Promise.all([loadBookings(), loadPacks()]);
  const feeByBooking = new Map<string, { fee: number; net: number }>();
  const bookingIds = (data ?? [])
    .map((row) => row.id as string)
    .filter(Boolean);
  if (bookingIds.length > 0) {
    const paid = await supabase
      .from("payments")
      .select("booking_id, amount_cents, held_fee_cents, status")
      .in("booking_id", bookingIds)
      .eq("status", "paid");
    const payRows = paid.error
      ? (
          await supabase
            .from("payments")
            .select("booking_id, amount_cents, status")
            .in("booking_id", bookingIds)
            .eq("status", "paid")
        ).data
      : paid.data;
    for (const row of payRows ?? []) {
      const bookingId = row.booking_id as string;
      const amount = Number(row.amount_cents ?? 0);
      const fee = Number(
        (row as { held_fee_cents?: number | null }).held_fee_cents ?? 0,
      );
      const prev = feeByBooking.get(bookingId) ?? { fee: 0, net: 0 };
      feeByBooking.set(bookingId, {
        fee: prev.fee + Math.max(0, fee),
        net: prev.net + Math.max(0, amount - Math.max(0, fee)),
      });
    }
  }

  const reserved = new Map<string, number>();
  for (const row of data ?? []) {
    const packId = (row as { client_package_id?: string | null }).client_package_id;
    if (packId && row.status === "confirmed") {
      reserved.set(packId, (reserved.get(packId) ?? 0) + 1);
    }
  }
  const leftByPack = new Map<string, number>();
  const usedByPack = new Map<string, number>();
  const totalByPack = new Map<string, number>();
  for (const pack of packs ?? []) {
    leftByPack.set(
      pack.id as string,
      remainingSessions({
        total: pack.total_sessions as number,
        used: pack.used_sessions as number,
        reserved: reserved.get(pack.id as string) ?? 0,
      }),
    );
    usedByPack.set(pack.id as string, pack.used_sessions as number);
    totalByPack.set(pack.id as string, pack.total_sessions as number);
  }

  const now = nowMs();
  const upcoming: BookingRow[] = [];
  const pending: BookingRow[] = [];
  const past: BookingRow[] = [];

  for (const row of data ?? []) {
    const service = row.services as
      | { name?: string; duration_min?: number }
      | { name?: string; duration_min?: number }[]
      | null;
    const serviceName = Array.isArray(service)
      ? service[0]?.name
      : service?.name;
    const durationMin =
      (Array.isArray(service) ? service[0]?.duration_min : service?.duration_min) ??
      60;
    const when = formatWhen(row.starts_at as string, timezone);
    const mapped: BookingRow = {
      id: row.id as string,
      name: row.customer_name as string,
      email: (row.customer_email as string) || "",
      phone: (row.customer_phone as string) || "",
      when,
      startsAt: row.starts_at as string,
      packageName: serviceName ?? "Package",
      deposit: formatMoney(
        (row.deposit_cents as number) / 100,
        currency,
      ),
      feeNote: (() => {
        const fee = feeByBooking.get(row.id as string);
        if (!fee || fee.fee <= 0) return null;
        return `Held fee ${formatMoney(fee.fee / 100, currency)} · you receive ${formatMoney(fee.net / 100, currency)}`;
      })(),
      status: row.status as string,
      durationMin,
      chatUrl: whatsappUrl(
        row.customer_phone as string | null,
        `Hi ${row.customer_name as string}, your ${serviceName ?? "session"} is booked for ${when}. The deposit is in.`,
        country,
      ),
      remindUrl: whatsappUrl(
        row.customer_phone as string | null,
        `Hi ${row.customer_name as string}, reminder: ${serviceName ?? "your booking"} with ${profile.display_name} is ${when}. The deposit already holds the date.`,
        country,
      ),
      remainingLeft: (() => {
        const packId = (row as { client_package_id?: string | null })
          .client_package_id;
        if (!packId || !leftByPack.has(packId)) return null;
        return leftByPack.get(packId) ?? 0;
      })(),
      packUsed: (() => {
        const packId = (row as { client_package_id?: string | null })
          .client_package_id;
        if (!packId || !usedByPack.has(packId)) return null;
        return usedByPack.get(packId) ?? 0;
      })(),
      packTotal: (() => {
        const packId = (row as { client_package_id?: string | null })
          .client_package_id;
        if (!packId || !totalByPack.has(packId)) return null;
        return totalByPack.get(packId) ?? 0;
      })(),
      clientHref: (() => {
        const email = ((row.customer_email as string) || "").trim().toLowerCase();
        return email ? `#${clientAnchor(email)}` : null;
      })(),
      intake: parseStoredIntake((row as { intake?: unknown }).intake),
      meetingUrl: ((row as { meeting_url?: string | null }).meeting_url as string | null) || null,
      seriesId: ((row as { series_id?: string | null }).series_id as string | null) || null,
      seriesIndex: ((row as { series_index?: number | null }).series_index as number | null) || null,
      seriesCount: null,
      seriesPhrase: "",
    };

    const start = new Date(row.starts_at as string).getTime();
    const status = row.status as string;
    if (status === "pending") pending.push(mapped);
    else if (
      status === "confirmed" &&
      start >= now
    ) {
      upcoming.push(mapped);
    } else {
      past.push(mapped);
    }
  }

  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const seriesId = (row as { series_id?: string | null }).series_id;
    if (seriesId) counts.set(seriesId, (counts.get(seriesId) ?? 0) + 1);
  }
  for (const list of [upcoming, pending, past]) {
    for (const row of list) {
      if (row.seriesId && counts.has(row.seriesId)) {
        row.seriesCount = counts.get(row.seriesId) ?? null;
      }
    }
  }

  const seriesIds = [...counts.keys()];

  async function loadServices() {
    const serviceSelects = [
      "id, name, duration_min, active, repeat_kind, repeat_count",
      "id, name, duration_min, active",
    ];
    for (const select of serviceSelects) {
      const result = await supabase
        .from("services")
        .select(select)
        .eq("vendor_id", user.id)
        .eq("active", true)
        .order("created_at", { ascending: true });
      if (!result.error) {
        return (result.data ?? []) as unknown as Array<Record<string, unknown>>;
      }
    }
    return [] as Array<Record<string, unknown>>;
  }

  const [seriesRowsResult, serviceRows, hourRowsResult] = await Promise.all([
    seriesIds.length
      ? supabase
          .from("booking_series")
          .select("id, repeat_kind, occurrence_count, status")
          .in("id", seriesIds)
      : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
    loadServices(),
    supabase.from("availability").select("weekday").eq("vendor_id", user.id),
  ]);

  const phrases = new Map<string, string>();
  for (const row of seriesRowsResult.data ?? []) {
    phrases.set(row.id as string, repeatPhrase(parseRepeatKind(row.repeat_kind)));
  }
  for (const list of [upcoming, pending, past]) {
    for (const row of list) {
      if (row.seriesId) row.seriesPhrase = phrases.get(row.seriesId) ?? "";
    }
  }

  const series: SeriesRow[] = [];
  for (const id of seriesIds) {
    const members = (data ?? []).filter(
      (row) => (row as { series_id?: string | null }).series_id === id,
    );
    const future = members.filter(
      (row) =>
        (row.status === "confirmed" || row.status === "pending") &&
        new Date(row.starts_at as string).getTime() >= now,
    );
    if (future.length === 0) continue;
    future.sort(
      (a, b) =>
        new Date(a.starts_at as string).getTime() -
        new Date(b.starts_at as string).getTime(),
    );
    const first = future[0];
    const service = first.services as { name?: string } | { name?: string }[] | null;
    const serviceName = Array.isArray(service) ? service[0]?.name : service?.name;
    series.push({
      id,
      name: first.customer_name as string,
      email: (first.customer_email as string) || "",
      packageName: serviceName ?? "Package",
      phrase: phrases.get(id) || "Repeats",
      left: future.filter((row) => row.status === "confirmed").length,
      total: members.length,
      nextWhen: formatWhen(first.starts_at as string, timezone),
    });
  }

  const packages = serviceRows.map((row) => {
    const kind = parseRepeatKind(row.repeat_kind);
    const count = Number(row.repeat_count ?? 1);
    return {
      id: row.id as string,
      name: row.name as string,
      durationMin: row.duration_min as number,
      repeating: Boolean(kind) && count >= 2,
    };
  });

  const seen = new Map<string, { name: string; email: string; phone: string }>();
  for (const row of data ?? []) {
    const email = ((row.customer_email as string) || "").toLowerCase();
    const phone = (row.customer_phone as string) || "";
    const key = email || phone;
    if (!key || seen.has(key)) continue;
    seen.set(key, {
      name: row.customer_name as string,
      email,
      phone,
    });
  }

  const nameByService = new Map<string, string>();
  for (const row of serviceRows) {
    nameByService.set(row.id as string, (row.name as string) || "Package");
  }
  // Fill names for pack services that may be inactive.
  const missingServiceIds = [
    ...new Set(
      (packs ?? [])
        .map((pack) => pack.service_id as string)
        .filter((id) => id && !nameByService.has(id)),
    ),
  ];
  if (missingServiceIds.length) {
    const { data: named } = await supabase
      .from("services")
      .select("id, name")
      .in("id", missingServiceIds);
    for (const row of named ?? []) {
      nameByService.set(row.id as string, (row.name as string) || "Package");
    }
  }

  const bookUrl = `${publicAppUrl()}/book/${(profile.slug as string) || ""}`;
  const grouped = new Map<string, ClientPackRow>();
  for (const pack of packs ?? []) {
    const total = pack.total_sessions as number;
    if (total < 2) continue;
    const email = ((pack.customer_email as string) || "").trim().toLowerCase();
    if (!email) continue;
    const id = pack.id as string;
    const remaining = leftByPack.get(id) ?? 0;
    const used = pack.used_sessions as number;
    const reservedCount = reserved.get(id) ?? 0;
    const last = nearComplete(remaining, total);
    const item = {
      id,
      packageName: nameByService.get(pack.service_id as string) ?? "Package",
      used,
      reserved: reservedCount,
      remaining,
      total,
      last,
    };
    const existing = grouped.get(email);
    if (existing) {
      existing.packs.push(item);
      if (!existing.phone && (pack.customer_phone as string)) {
        existing.phone = (pack.customer_phone as string) || "";
      }
      if (!existing.name && (pack.customer_name as string)) {
        existing.name = pack.customer_name as string;
      }
    } else {
      grouped.set(email, {
        id: email,
        name: (pack.customer_name as string) || email,
        email,
        phone: (pack.customer_phone as string) || "",
        packs: [item],
      });
    }
  }

  const clientPacks: ClientPackRow[] = [...grouped.values()]
    .map((row) => {
      const packsSorted = [...row.packs].sort(
        (a, b) => Number(b.last) - Number(a.last) || b.remaining - a.remaining,
      );
      const lastPack = packsSorted.find((pack) => pack.last);
      return {
        ...row,
        packs: packsSorted,
        chatUrl: lastPack
          ? whatsappUrl(
              row.phone,
              `Hi ${row.name}, last session left on your ${lastPack.packageName} pack. Book it here: ${bookUrl}`,
              country,
            )
          : null,
      };
    })
    .sort((a, b) => {
      const aLast = a.packs.some((pack) => pack.last);
      const bLast = b.packs.some((pack) => pack.last);
      if (aLast !== bLast) return aLast ? -1 : 1;
      const aLeft = a.packs.reduce((sum, pack) => sum + pack.remaining, 0);
      const bLeft = b.packs.reduce((sum, pack) => sum + pack.remaining, 0);
      return bLeft - aLeft;
    });

  for (const list of [upcoming, pending, past]) {
    for (const row of list) {
      if (row.clientHref && !grouped.has(row.email.trim().toLowerCase())) {
        row.clientHref = null;
      }
    }
  }

  past.reverse();

  const weekdays = [
    ...new Set((hourRowsResult.data ?? []).map((row) => Number(row.weekday))),
  ].filter((day) => Number.isFinite(day));
  const days = upcomingOpenDays(
    weekdays,
    profile.booking_window_days,
    new Date(),
    timezone,
  );
  const terms = proTerms(profile.booking_terms);

  return (
    <BookingsBoard
      upcoming={upcoming}
      pending={pending}
      past={past}
      series={series}
      clientPacks={planHasGrowth(profile) ? clientPacks : []}
      timezone={timezone}
      currency={currency}
      slug={(profile.slug as string) || ""}
      packages={packages}
      clients={[...seen.values()]}
      terms={terms}
      days={days}
    />
  );
}
