import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ManageSurface } from "@/components/booking/ManageSurface";
import { balanceForBooking } from "@/lib/client-packages";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { nowMs } from "@/lib/now";
import { loadVendorPage } from "@/lib/vendor-page";
import { formatWhen } from "@/lib/when";

import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { title: "Your booking", robots: NOINDEX };
export const dynamic = "force-dynamic";

export default async function ManageBookingPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) notFound();

  const admin = createAdminSupabase();
  const full = await admin
    .from("bookings")
    .select(
      "id, vendor_id, service_id, status, starts_at, deposit_cents, balance_paid_at, customer_email, client_package_id, meeting_url, series_id, series_index, services(name, duration_min, price_cents, location)",
    )
    .eq("manage_token", token)
    .maybeSingle();
  const booking = full.error
    ? (
        await admin
          .from("bookings")
          .select(
            "id, vendor_id, service_id, status, starts_at, deposit_cents, balance_paid_at, customer_email, services(name, duration_min, price_cents, location)",
          )
          .eq("manage_token", token)
          .maybeSingle()
      ).data
    : full.data;

  if (!booking) notFound();

  const page = await loadVendorPage(slug);
  if (!page || page.isDemo) notFound();

  const { data: profile } = await admin
    .from("profiles")
    .select("id, slug, display_name, timezone, currency")
    .eq("id", booking.vendor_id)
    .maybeSingle();

  if (!profile || profile.slug !== slug) notFound();

  const service = booking.services as
    | {
        name?: string;
        duration_min?: number;
        price_cents?: number;
        location?: string | null;
      }
    | {
        name?: string;
        duration_min?: number;
        price_cents?: number;
        location?: string | null;
      }[]
    | null;
  const pack = Array.isArray(service) ? service[0] : service;
  const timezone = (profile.timezone as string) || "Africa/Lagos";
  const currency = (profile.currency as string) || "NGN";
  const rest = Math.max(
    0,
    ((pack?.price_cents ?? 0) - (booking.deposit_cents as number)) / 100,
  );
  const lang = await getLang();
  const t = dict(lang);

  let remaining = 0;
  let packUsed: number | null = null;
  let packTotal: number | null = null;
  try {
    const balance = await balanceForBooking(admin, {
      id: booking.id as string,
      vendor_id: booking.vendor_id as string,
      service_id: (booking.service_id as string) || null,
      customer_email: (booking.customer_email as string) || null,
      client_package_id:
        ((booking as { client_package_id?: string | null }).client_package_id as
          | string
          | null) ?? null,
      status: booking.status as string,
    });
    remaining = balance?.remaining ?? 0;
    packUsed = balance?.used ?? null;
    packTotal = balance?.total ?? null;
  } catch {
    remaining = 0;
  }

  const seriesId =
    ((booking as { series_id?: string | null }).series_id as string | null) ?? null;
  let seriesCount = 0;
  let seriesLeft = 0;
  if (seriesId) {
    const { data: members } = await admin
      .from("bookings")
      .select("id, status, starts_at")
      .eq("series_id", seriesId);
    seriesCount = members?.length ?? 0;
    const now = nowMs();
    seriesLeft = (members ?? []).filter(
      (row) =>
        (row.status === "confirmed" || row.status === "pending") &&
        new Date(row.starts_at as string).getTime() >= now,
    ).length;
  }

  return (
    <ManageSurface
      slug={slug}
      token={token}
      bookingId={booking.id as string}
      lang={lang}
      copy={t.manage}
      vendor={(profile.display_name as string) || page.name}
      packageName={pack?.name ?? "Package"}
      when={formatWhen(booking.starts_at as string, timezone)}
      status={booking.status as string}
      rest={rest}
      restPaid={Boolean(booking.balance_paid_at)}
      currency={currency}
      days={page.days}
      durationMin={pack?.duration_min ?? 60}
      location={(pack?.location as string) || ""}
      remaining={remaining}
      packUsed={packUsed}
      packTotal={packTotal}
      meetingUrl={((booking as { meeting_url?: string | null }).meeting_url as string | null) || ""}
      seriesIndex={
        ((booking as { series_index?: number | null }).series_index as number | null) ?? null
      }
      seriesCount={seriesCount}
      seriesLeft={seriesLeft}
      mark={page.showHeldMark}
      portal={page.growth}
    />
  );
}
