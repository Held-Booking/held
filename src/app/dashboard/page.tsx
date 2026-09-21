import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { CopyDraft } from "@/components/dashboard/CopyDraft";
import { CopyLink } from "@/components/dashboard/CopyLink";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import {
  HomeAgenda,
  type HomeAgendaItem,
} from "@/components/dashboard/HomeAgenda";
import nextDynamic from "next/dynamic";

const HomeStats = nextDynamic(
  () =>
    import("@/components/dashboard/HomeStats").then((mod) => mod.HomeStats),
  {
    loading: () => (
      <div className="mt-6 h-64 animate-pulse rounded-[1.5rem] bg-mist" aria-hidden />
    ),
  },
);
import {
  dashCsv,
  parseDashRange,
  summarizeDash,
  type DashBooking,
} from "@/lib/dashboard-stats";
import { PAYSTACK_COUNTRIES } from "@/lib/gateways";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { publicAppUrl } from "@/lib/origin";
import { planHasGrowth, planIsLive } from "@/lib/plan";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { requireVendor } from "@/lib/supabase/vendor";
import { addCalendarDays, instantFromZoned, zonedParts } from "@/lib/timezone";
import { formatMoney } from "@/lib/utils";
import { formatWhen } from "@/lib/when";

export const metadata: Metadata = {
  title: "Home",
};

export const dynamic = "force-dynamic";

export default async function DashboardHomePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const { supabase, user, profile } = await requireVendor();
  const t = dict(await getLang());
  const timezone = (profile.timezone as string) || "Africa/Lagos";
  const currency = (profile.currency as string) || "NGN";
  const query = await searchParams;
  const growth = planHasGrowth(profile);
  const range = growth ? parseDashRange(query, timezone) : null;
  const now = new Date();
  const todayId = zonedParts(now, timezone).dateId;
  const dayStart = instantFromZoned(todayId, 0, timezone);
  const dayEnd = instantFromZoned(addCalendarDays(todayId, 1), 0, timezone);

  // Never block home paint on Google Calendar writes.
  if (profile.google_refresh_token && isServiceRoleConfigured()) {
    const vendorId = user.id;
    after(async () => {
      try {
        const { createAdminSupabase } = await import("@/lib/supabase/admin");
        const { backfillUpcomingGoogle } = await import("@/lib/meeting");
        await backfillUpcomingGoogle(createAdminSupabase(), vendorId);
      } catch {
        // Soft fail — home already painted.
      }
    });
  }

  const [
    { count: packageCount },
    { count: hourCount },
    { count: todayCount },
    todayRows,
    nextRows,
    rangeRows,
    packageRows,
  ] = await Promise.all([
    supabase
      .from("services")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", user.id),
    supabase
      .from("availability")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", user.id),
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", user.id)
      .eq("status", "confirmed")
      .gte("starts_at", dayStart.toISOString())
      .lt("starts_at", dayEnd.toISOString()),
    supabase
      .from("bookings")
      .select("id, customer_name, starts_at, services(name)")
      .eq("vendor_id", user.id)
      .eq("status", "confirmed")
      .gte("starts_at", now.toISOString())
      .lt("starts_at", dayEnd.toISOString())
      .order("starts_at", { ascending: true })
      .limit(6),
    supabase
      .from("bookings")
      .select("id, customer_name, starts_at, services(name)")
      .eq("vendor_id", user.id)
      .eq("status", "confirmed")
      .gte("starts_at", dayEnd.toISOString())
      .order("starts_at", { ascending: true })
      .limit(1),
    range
      ? loadDashBookings(
          supabase,
          user.id,
          range.start.toISOString(),
          range.end.toISOString(),
        )
      : Promise.resolve([] as DashBooking[]),
    supabase
      .from("services")
      .select("id, name")
      .eq("vendor_id", user.id)
      .eq("active", true)
      .order("created_at", { ascending: true })
      .limit(8),
  ]);
  const summary = range ? summarizeDash(rangeRows, range, timezone) : null;
  const csv = range
    ? dashCsv(rangeRows, timezone, currency, formatWhen, formatMoney)
    : "";

  const country = ((profile.country as string) || "NG").toUpperCase();
  const needsBank =
    PAYSTACK_COUNTRIES.has(country) && !profile.paystack_subaccount;
  const live = planIsLive(profile.plan_expires_at);
  const hasPackages = (packageCount ?? 0) > 0;
  const hasHours = (hourCount ?? 0) > 0;
  const ready = hasPackages && hasHours && !needsBank;
  const pageUrl = `${publicAppUrl()}/book/${profile.slug}`;

  const todayAgenda = toAgenda(todayRows.data ?? []);
  const nextAgenda = toAgenda(nextRows.data ?? [])[0] ?? null;
  const setupSteps = [
    { done: hasPackages, href: "/dashboard/services", label: "Add a package" },
    { done: hasHours, href: "/dashboard/settings?panel=hours", label: "Set your hours" },
    { done: !needsBank, href: "/dashboard/settings?panel=bank", label: "Add your bank" },
  ];
  const description =
    ready && live
      ? (todayCount ?? 0) > 0
        ? `${todayCount} confirmed today · page is live`
        : "Page is live · waiting for the next booking"
      : ready && !live
        ? t.dash.pausedPage
        : t.dash.finishSetup;

  return (
    <div>
      <DashPageHeader
        title={profile.display_name}
        description={description}
        actions={
          <>
            <CopyLink
              value={pageUrl}
              label="Copy page link"
              className="rounded-xl sm:min-h-11"
            />
            <Link
              href={pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-4 text-sm text-paper hover:bg-void-2"
            >
              View page
            </Link>
          </>
        }
      />

      {!ready ? (
        <section className="mt-8 overflow-hidden rounded-2xl border border-signal/25 bg-signal/[0.06]">
          <div className="border-b border-line/70 px-4 py-3.5 sm:px-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-signal">
              Get ready to take bookings
            </p>
            <p className="mt-1 text-sm text-dim">
              Three steps. Open each one, fill it in, come back here.
            </p>
          </div>
          <ol className="divide-y divide-line/70">
            {setupSteps.map((step, index) => (
              <li
                key={step.href}
                className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-paper">
                    {index + 1}. {step.label}
                  </p>
                  <p className="mt-0.5 text-xs text-dim">
                    {step.done ? "Done" : "Still needed"}
                  </p>
                </div>
                <Link
                  href={step.href}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-full bg-paper px-3.5 text-sm font-medium text-void"
                >
                  {step.done ? "Review" : "Do this"}
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <HomeAgenda
        timezone={timezone}
        today={todayAgenda}
        next={nextAgenda}
        todayCount={todayCount ?? 0}
      />

      {range && summary ? (
        <HomeStats
          rangeId={range.id}
          fromId={range.fromId}
          toId={range.toId}
          label={range.label}
          timezone={timezone}
          currency={currency}
          todayCount={todayCount ?? 0}
          summary={summary}
          csv={csv}
          csvName={`held-${range.fromId}-to-${range.toId}.csv`}
        />
      ) : (
        <section className="mt-8 overflow-hidden rounded-2xl border border-line bg-void-2 px-4 py-4 sm:px-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-dim">
            Growth
          </p>
          <p className="mt-2 text-sm leading-relaxed text-dim">
            Performance charts, package tracking, reminders, and repeating visits
            are on{" "}
            <Link href="/dashboard/billing" className="text-signal hover:underline">
              Growth
            </Link>
            . Your bookings and page stay as they are.
          </p>
        </section>
      )}

      <CopyDraft
        name={(profile.display_name as string) || "Held"}
        pageUrl={pageUrl}
        packages={(packageRows.data ?? []).map((row) => ({
          id: row.id as string,
          name: (row.name as string) || "Package",
        }))}
      />
          <p className="mt-6 text-sm text-dim">
            Need more page copy?{" "}
            <Link href="/dashboard/storefront" className="text-signal hover:underline">
              Edit Your page
            </Link>
            {" · "}
            <Link href="/dashboard/clients" className="text-signal hover:underline">
              Clients
            </Link>
          </p>
    </div>
  );
}


function toAgenda(rows: Array<Record<string, unknown>>): HomeAgendaItem[] {
  return rows.map((row) => {
    const service = row.services as
      | { name?: string }
      | { name?: string }[]
      | null;
    const pack = Array.isArray(service) ? service[0] : service;
    return {
      id: row.id as string,
      name: (row.customer_name as string) || "Client",
      packageName: pack?.name || "Package",
      startsAt: row.starts_at as string,
    };
  });
}

type VendorDb = Awaited<ReturnType<typeof requireVendor>>["supabase"];

async function loadDashBookings(
  supabase: VendorDb,
  vendorId: string,
  startIso: string,
  endIso: string,
): Promise<DashBooking[]> {
  const selects = [
    "id, customer_name, customer_email, customer_phone, starts_at, status, deposit_cents, balance_paid_at, no_show_outcome, services(name, price_cents)",
    "id, customer_name, customer_email, customer_phone, starts_at, status, deposit_cents, balance_paid_at, services(name, price_cents)",
    "id, customer_name, customer_email, customer_phone, starts_at, status, deposit_cents, services(name, price_cents)",
    "id, customer_name, customer_email, customer_phone, starts_at, status, deposit_cents, services(name)",
    "id, customer_name, customer_email, starts_at, status, deposit_cents, services(name)",
    "id, customer_name, customer_email, starts_at, status, deposit_cents",
  ];
  const pageSize = 1000;
  const cap = 5000;
  const rows: Array<Record<string, unknown>> = [];
  let select = selects[0];
  let offset = 0;

  for (const candidate of selects) {
    const first = await supabase
      .from("bookings")
      .select(candidate)
      .eq("vendor_id", vendorId)
      .gte("starts_at", startIso)
      .lt("starts_at", endIso)
      .order("starts_at", { ascending: false })
      .range(0, pageSize - 1);
    if (first.error) continue;
    select = candidate;
    rows.push(
      ...((first.data ?? []) as unknown as Array<Record<string, unknown>>),
    );
    offset = rows.length;
    break;
  }

  while (offset < cap && offset > 0 && offset % pageSize === 0) {
    const next = await supabase
      .from("bookings")
      .select(select)
      .eq("vendor_id", vendorId)
      .gte("starts_at", startIso)
      .lt("starts_at", endIso)
      .order("starts_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (next.error) break;
    const batch = (next.data ?? []) as unknown as Array<Record<string, unknown>>;
    if (batch.length === 0) break;
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += batch.length;
  }

  return rows.map((row) => {
    const service = row.services as
      | { name?: string; price_cents?: number }
      | { name?: string; price_cents?: number }[]
      | null;
    const pack = Array.isArray(service) ? service[0] : service;
    return {
      id: row.id as string,
      name: (row.customer_name as string) || "",
      email: (row.customer_email as string) || "",
      phone: (row.customer_phone as string) || "",
      startsAt: row.starts_at as string,
      status: row.status as string,
      depositCents: (row.deposit_cents as number) || 0,
      priceCents:
        typeof pack?.price_cents === "number" ? pack.price_cents : null,
      restPaid: Boolean(
        (row as { balance_paid_at?: string | null }).balance_paid_at,
      ),
      packageName: pack?.name || "Package",
      noShowOutcome:
        ((row as { no_show_outcome?: string | null }).no_show_outcome as
          | string
          | null
          | undefined) ?? null,
    };
  });
}
