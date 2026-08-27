import type { Metadata } from "next";
import Link from "next/link";
import { ShareBar } from "@/components/dashboard/ShareBar";
import { CopyDraft } from "@/components/dashboard/CopyDraft";
import { HomeStats } from "@/components/dashboard/HomeStats";
import { ReviewAsk } from "@/components/dashboard/ReviewAsk";
import {
  dashCsv,
  parseDashRange,
  summarizeDash,
  type DashBooking,
} from "@/lib/dashboard-stats";
import { PAYSTACK_COUNTRIES } from "@/lib/gateways";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { pagePathLabel } from "@/lib/page-url";
import { planDaysLeft, planHasGrowth, planIsLive } from "@/lib/plan";
import { reviewTableMissing } from "@/lib/reviews";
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

  const [
    { count: packageCount },
    { count: hourCount },
    { count: todayCount },
    { data: nextBooking },
    { count: confirmedCount },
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
      .select("customer_name, starts_at, services(name)")
      .eq("vendor_id", user.id)
      .eq("status", "confirmed")
      .gte("starts_at", now.toISOString())
      .order("starts_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", user.id)
      .eq("status", "confirmed"),
  ]);

  const rangeRows = range
    ? await loadDashBookings(
        supabase,
        user.id,
        range.start.toISOString(),
        range.end.toISOString(),
      )
    : [];
  const summary = range ? summarizeDash(rangeRows, range, timezone) : null;
  const csv = range
    ? dashCsv(rangeRows, timezone, currency, formatWhen, formatMoney)
    : "";

  const country = ((profile.country as string) || "NG").toUpperCase();
  const needsBank =
    PAYSTACK_COUNTRIES.has(country) && !profile.paystack_subaccount;
  const live = planIsLive(profile.plan_expires_at);
  const daysLeft = planDaysLeft(profile.plan_expires_at);
  const paid =
    profile.plan_status === "active" || profile.plan_status === "canceled";
  const hasPackages = (packageCount ?? 0) > 0;
  const hasHours = (hourCount ?? 0) > 0;
  const ready = hasPackages && hasHours && !needsBank;
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "http://localhost:3000";
  const pageUrl = `${origin}/book/${profile.slug}`;
  const shareUrl = `https://wa.me/?text=${encodeURIComponent(`Book with ${profile.display_name}: ${pageUrl}`)}`;
  const emailShare = `mailto:?subject=${encodeURIComponent(`Book with ${profile.display_name}`)}&body=${encodeURIComponent(pageUrl)}`;

  let showReview = false;
  if (paid || (confirmedCount ?? 0) > 0) {
    const reviewRow = await supabase
      .from("held_reviews")
      .select("id")
      .eq("vendor_id", user.id)
      .maybeSingle();
    const flags = await supabase
      .from("profiles")
      .select("review_prompt_hidden_at")
      .eq("id", user.id)
      .maybeSingle();
    if (
      !reviewTableMissing(reviewRow.error?.message) &&
      !reviewTableMissing(flags.error?.message) &&
      !reviewRow.data &&
      !(flags.data as { review_prompt_hidden_at?: string | null } | null)
        ?.review_prompt_hidden_at
    ) {
      showReview = true;
    }
  }

  const nextService = nextBooking?.services as
    | { name?: string }
    | { name?: string }[]
    | null
    | undefined;
  const nextName = Array.isArray(nextService)
    ? nextService[0]?.name
    : nextService?.name;

  const steps = [
    {
      done: hasPackages,
      href: "/dashboard/services",
      label: t.dash.addPackage,
    },
    {
      done: hasHours,
      href: "/dashboard/availability",
      label: t.dash.setHours,
    },
    {
      done: !needsBank,
      href: "/dashboard/settings",
      label: t.dash.addBank,
    },
    {
      done: Boolean(profile.whatsapp),
      href: "/dashboard/settings",
      label: t.dash.addWa,
    },
  ];

  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-signal">
        home
      </p>
      <h1 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
        {profile.display_name}
      </h1>
      <p className="mt-2 text-sm text-dim">{pagePathLabel(origin, profile.slug as string)}</p>
      <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-dim sm:text-base md:mx-0">
        {ready && live
          ? t.dash.pageReady
          : ready && !live
            ? t.dash.pausedPage
            : t.dash.finishSetup}
      </p>

      <ShareBar
        pageUrl={pageUrl}
        shareUrl={shareUrl}
        emailShare={emailShare}
        viewHref={`/book/${profile.slug}`}
        copyLabel={t.dash.copy}
        copiedLabel={t.dash.copied}
        shareLabel={t.dash.share}
        emailLabel={t.dash.shareEmail}
        viewLabel={t.dash.view}
      />

      {!ready ? (
        <ul className="mx-auto mt-8 max-w-lg space-y-2 md:mx-0">
          {steps.map((step) => (
            <li key={step.label}>
              <Link
                href={step.href}
                className="flex items-center justify-between rounded-2xl border border-line bg-void-2 px-4 py-3 text-sm"
              >
                <span>{step.label}</span>
                <span className={step.done ? "text-signal" : "text-dim"}>
                  {step.done ? t.dash.done : t.dash.open}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {needsBank ? (
        <p className="mx-auto mt-6 max-w-lg rounded-xl border border-line bg-void-2 px-4 py-3 text-sm md:mx-0">
          Deposits stay closed until you add a bank.{" "}
          <Link href="/dashboard/settings" className="text-signal">
            Add bank
          </Link>
        </p>
      ) : null}
      {!profile.plan_expires_at ? null : !paid && live ? (
        <p className="mx-auto mt-6 max-w-lg rounded-xl border border-line bg-void-2 px-4 py-3 text-sm md:mx-0">
          {daysLeft} day{daysLeft === 1 ? "" : "s"} left on the Held trial. Then{" "}
          <Link href="/dashboard/billing" className="text-signal">
            Starter $12 or Growth $29 a month
          </Link>
          .
        </p>
      ) : !live ? (
        <p className="mx-auto mt-6 max-w-lg rounded-xl border border-line bg-void-2 px-4 py-3 text-sm md:mx-0">
          The trial ended. Pay Held to keep taking deposits.{" "}
          <Link href="/dashboard/billing" className="text-signal">
            Billing
          </Link>
        </p>
      ) : null}

      {nextBooking ? (
        <div className="mx-auto mt-8 max-w-lg rounded-2xl border border-line bg-void-2 px-4 py-4 md:mx-0">
          <p className="text-xs uppercase tracking-[0.18em] text-dim">{t.dash.next}</p>
          <p className="mt-2 font-medium">{nextBooking.customer_name as string}</p>
          <p className="text-sm text-dim">
            {nextName ?? "Package"} ·{" "}
            {formatWhen(nextBooking.starts_at as string, timezone)}
          </p>
        </div>
      ) : null}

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
        <div className="mx-auto mt-8 max-w-lg md:mx-0">
          <p className="text-sm text-dim">
            {(todayCount ?? 0) > 0
              ? `${todayCount} ${t.dash.bookingsToday}`
              : t.dash.noBookings}
          </p>
          <p className="mt-3 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
            The board, pack tracking, reminders, and repeating visits are on{" "}
            <Link href="/dashboard/billing" className="text-signal">
              Growth
            </Link>
            . Existing data stays.
          </p>
        </div>
      )}

      {showReview ? (
        <ReviewAsk displayName={(profile.display_name as string) || ""} />
      ) : null}
      <CopyDraft
        name={(profile.display_name as string) || "Held"}
        pageUrl={pageUrl}
      />
    </div>
  );
}

type VendorDb = Awaited<ReturnType<typeof requireVendor>>["supabase"];

async function loadDashBookings(
  supabase: VendorDb,
  vendorId: string,
  startIso: string,
  endIso: string,
): Promise<DashBooking[]> {
  const selects = [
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
    };
  });
}
