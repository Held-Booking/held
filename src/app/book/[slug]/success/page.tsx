import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { ConfirmRefresh } from "@/components/booking/ConfirmRefresh";
import { BookBar } from "@/components/booking/BookBar";
import { PayRestButton } from "@/components/booking/PayRestButton";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { googleCalendarUrl, icsHref } from "@/lib/calendar";
import { DEMO_SLUG } from "@/lib/constants";
import { dict, fill } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import {
  confirmPaystackReference,
  firstQuery,
} from "@/lib/paystack-confirm";
import { getStripe } from "@/lib/stripe";
import { fulfillCheckoutSession } from "@/lib/stripe-fulfill";
import {
  isPaystackConfigured,
  isServiceRoleConfigured,
  isStripeConfigured,
} from "@/lib/supabase/config";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { formatMoney, cn } from "@/lib/utils";
import { formatWhen } from "@/lib/when";
import { whatsappUrl } from "@/lib/whatsapp";

import { HOLD_COOKIE, parseHoldCookie } from "@/lib/booking-access";
import { portalEmailFromCookie } from "@/lib/portal";
import {
  bookingBelongsToVendor,
  bookingGroupConfirmed,
  customerMaySeePrivateBookingDetails,
  successPageDisclosure,
} from "@/lib/success-view";
import { loadVendorPage } from "@/lib/vendor-page";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Booked",
  robots: NOINDEX,
};

export const dynamic = "force-dynamic";

export default async function BookSuccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    session_id?: string | string[];
    reference?: string | string[];
    trxref?: string | string[];
  }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const sessionId = firstQuery(query.session_id);
  const reference = firstQuery(query.reference) || firstQuery(query.trxref);
  const lang = await getLang();
  const t = dict(lang);
  const page = await loadVendorPage(slug);

  let paid = false;
  let paymentRecorded = false;
  let unallocated = false;
  let cancelled = false;
  let detail = t.success.notYet;
  let bookingId: string | null = null;

  if (isServiceRoleConfigured()) {
    if (reference && isPaystackConfigured()) {
      try {
        const result = await confirmPaystackReference(reference);
        if (result.ok) {
          paid = true;
          paymentRecorded = true;
          bookingId = result.bookingId;
          detail = t.success.holds;
        } else if (result.error === "processing") {
          detail = t.success.processing;
        } else if ("cancelled" in result && result.cancelled) {
          paymentRecorded = true;
          cancelled = true;
          bookingId = "bookingId" in result ? (result.bookingId as string) : null;
          detail = t.success.cancelled;
        } else if ("unallocated" in result && result.unallocated) {
          paymentRecorded = true;
          unallocated = true;
          bookingId = "bookingId" in result ? (result.bookingId as string) : null;
          detail = t.success.unallocated;
        } else {
          detail = result.error ?? t.success.confirmFail;
        }
      } catch (error) {
        console.error("Paystack booking confirm failed", error instanceof Error ? error.message : "confirm failed");
        detail = t.success.confirmFail;
      }
    } else if (sessionId && isStripeConfigured()) {
      try {
        const session = await getStripe().checkout.sessions.retrieve(sessionId);
        bookingId = session.metadata?.booking_id ?? null;
        const result = await fulfillCheckoutSession(session);
        if (result.ok && session.payment_status === "paid") {
          paid = true;
          paymentRecorded = true;
          detail = t.success.holds;
        } else if ("cancelled" in result && result.cancelled) {
          paymentRecorded = true;
          cancelled = true;
          detail = t.success.cancelled;
        } else if ("unallocated" in result && result.unallocated) {
          paymentRecorded = true;
          unallocated = true;
          detail = t.success.unallocated;
        } else {
          detail = result.ok ? t.success.processing : (result.error ?? t.success.confirmFail);
        }
      } catch {
        detail = t.success.confirmFail;
      }
    }
  }

  let chatUrl: string | null = null;
  let calendarUrl: string | null = null;
  let calendarFile: string | null = null;
  let manageUrl: string | null = null;
  let receipt: {
    vendor: string;
    packageName: string;
    when: string;
    deposit: string;
    rest: string;
    restAmount: number;
    restPaid: boolean;
    location: string;
    token: string | null;
    meetingUrl: string;
    seriesDates: string[];
  } | null = null;

  if ((paid || unallocated || cancelled) && bookingId && isServiceRoleConfigured()) {
    try {
      const admin = createAdminSupabase();
      const { data: slugVendor } = await admin
        .from("profiles")
        .select("id, slug")
        .eq("slug", slug)
        .maybeSingle();
      const full = await admin
        .from("bookings")
        .select(
          "id, status, customer_name, customer_email, starts_at, ends_at, deposit_cents, balance_paid_at, manage_token, hold_token, meeting_url, series_id, vendor_id, services(name, price_cents, location)",
        )
        .eq("id", bookingId)
        .maybeSingle();
      const booking = full.error
        ? (
            await admin
              .from("bookings")
              .select(
                "id, status, customer_name, customer_email, starts_at, ends_at, deposit_cents, balance_paid_at, manage_token, hold_token, vendor_id, services(name, price_cents, location)",
              )
              .eq("id", bookingId)
              .maybeSingle()
          ).data
        : full.data;
      const vendorMatch = bookingBelongsToVendor(
        booking?.vendor_id as string | undefined,
        slugVendor?.id as string | undefined,
      );
      if (!vendorMatch) {
        paid = false;
        unallocated = false;
        cancelled = false;
        paymentRecorded = false;
        receipt = null;
        manageUrl = null;
        detail = t.success.wrongPage;
      } else if (booking?.vendor_id) {
        const holdTokenForState =
          ((booking as { hold_token?: string | null }).hold_token as string | null) ||
          "";
        const seriesIdForState =
          ((booking as { series_id?: string | null }).series_id as string | null) || "";
        let seriesStatuses: string[] = [String(booking.status ?? "")];
        if (holdTokenForState) {
          const { data: members } = await admin
            .from("bookings")
            .select("status, series_id, vendor_id")
            .eq("hold_token", holdTokenForState)
            .eq("vendor_id", booking.vendor_id);
          seriesStatuses = (members ?? [])
            .filter((row) =>
              seriesIdForState
                ? row.series_id === seriesIdForState
                : !row.series_id,
            )
            .map((row) => String(row.status ?? ""));
        }
        let fulfillmentStatus: string | null = null;
        if (reference) {
          const { data: payment } = await admin
            .from("payments")
            .select("status, fulfillment_status")
            .eq("stripe_id", reference)
            .maybeSingle();
          if (payment?.status === "paid") paymentRecorded = true;
          fulfillmentStatus = (payment?.fulfillment_status as string | null) ?? null;
        } else if (sessionId) {
          const { data: payment } = await admin
            .from("payments")
            .select("status, fulfillment_status")
            .eq("stripe_id", sessionId)
            .maybeSingle();
          if (payment?.status === "paid") paymentRecorded = true;
          fulfillmentStatus = (payment?.fulfillment_status as string | null) ?? null;
        }
        const confirmed = bookingGroupConfirmed({
          bookingId,
          vendorId: booking.vendor_id as string,
          status: String(booking.status ?? ""),
          seriesStatuses,
          fulfillmentStatus,
        });
        const jar = await cookies();
        const authorized = customerMaySeePrivateBookingDetails({
          bookingId,
          holdToken: (booking as { hold_token?: string | null }).hold_token,
          customerEmail: (booking as { customer_email?: string | null }).customer_email,
          holdCookie: parseHoldCookie(jar.get(HOLD_COOKIE)?.value),
          portalEmail: await portalEmailFromCookie(),
        });
        const disclosure = successPageDisclosure({
          vendorMatch: true,
          bookingConfirmed: confirmed,
          paymentRecorded,
          authorized,
          bookingCancelled: String(booking.status ?? "") === "cancelled" || cancelled,
        });
        paid = disclosure.showBooked;
        unallocated = disclosure.unallocated;
        cancelled = disclosure.cancelled;
        if (disclosure.cancelled) detail = t.success.cancelled;
        else if (disclosure.unallocated) detail = t.success.unallocated;
        if (!disclosure.showPrivateDetails) {
          receipt = null;
          manageUrl = null;
          calendarUrl = null;
          calendarFile = null;
          chatUrl = null;
          if (disclosure.showBooked) detail = t.success.paidGeneric;
        } else {
        const { data: studio } = await admin
          .from("profiles")
          .select("display_name, whatsapp, country, timezone, currency, slug")
          .eq("id", booking.vendor_id)
          .maybeSingle();
        const service = booking.services as
          | { name?: string; price_cents?: number; location?: string | null }
          | { name?: string; price_cents?: number; location?: string | null }[]
          | null;
        const pack = Array.isArray(service) ? service[0] : service;
        const timezone = (studio?.timezone as string) || "Africa/Lagos";
        const currency = (studio?.currency as string) || "NGN";
        const when = formatWhen(booking.starts_at as string, timezone);
        const deposit = (booking.deposit_cents as number) / 100;
        const price = (pack?.price_cents ?? 0) / 100;
        const rest = Math.max(0, price - deposit);
        const token = disclosure.showManageLink
          ? (booking.manage_token as string) || null
          : null;
        const meetingUrl = ((booking as { meeting_url?: string | null }).meeting_url as string | null) || "";
        const seriesId = ((booking as { series_id?: string | null }).series_id as string | null) || "";
        let seriesDates: string[] = [];
        if (seriesId) {
          const { data: members } = await admin
            .from("bookings")
            .select("starts_at, status")
            .eq("series_id", seriesId)
            .order("starts_at", { ascending: true });
          seriesDates = (members ?? [])
            .filter((row) => row.status !== "cancelled")
            .map((row) => formatWhen(row.starts_at as string, timezone));
        }
        receipt = {
          vendor: (studio?.display_name as string) || "Held",
          packageName: pack?.name ?? "Package",
          when,
          deposit: formatMoney(deposit, currency),
          rest: rest > 0 ? formatMoney(rest, currency) : "",
          restAmount: rest,
          restPaid: Boolean(booking.balance_paid_at),
          location: (pack?.location as string) || "",
          token,
          meetingUrl,
          seriesDates,
        };
        const verifiedSlug = (studio?.slug as string) || slug;
        if (token) manageUrl = `/book/${verifiedSlug}/manage/${token}`;
        const cal = {
          title: `${receipt.packageName} with ${receipt.vendor}`,
          start: new Date(booking.starts_at as string),
          end: new Date(booking.ends_at as string),
          details: `Deposit ${receipt.deposit}${receipt.rest ? `. ${receipt.rest} due at the booking.` : ""}${meetingUrl ? `. Join ${meetingUrl}` : ""}`,
          location: meetingUrl || receipt.location || undefined,
        };
        calendarUrl = googleCalendarUrl(cal);
        calendarFile = icsHref(cal);
        chatUrl = whatsappUrl(
          studio?.whatsapp as string | null,
          `Hi ${studio?.display_name || "there"}, I just booked ${receipt.packageName} for ${when}.`,
          (studio?.country as string) || "NG",
        );
        }
      }
    } catch {
      paid = false;
      unallocated = false;
      cancelled = false;
      receipt = null;
      manageUrl = null;
      calendarUrl = null;
      calendarFile = null;
      chatUrl = null;
      detail = t.success.confirmFail;
    }
  }

  return (
    <main className="relative flex min-h-dvh flex-1 flex-col items-center justify-center overflow-x-clip bg-void px-4 pb-16 held-below-nav text-center">
      {slug === DEMO_SLUG ? (
        <SiteHeader lang={lang} labels={t.nav} />
      ) : (
        <BookBar
          lang={lang}
          mark={page?.showHeldMark ?? true}
          yours={page?.growth ? t.portal.yours : undefined}
        />
      )}
      <div className="pointer-events-none absolute h-48 w-48 rounded-full bg-signal/20 blur-3xl sm:h-64 sm:w-64" />
      <ConfirmRefresh paid={paid} />
      <BrandWordmark className="relative text-2xl sm:text-3xl" />
      <h1
        className={cn(
          "relative mt-5 font-display leading-tight tracking-[-0.03em]",
          paid
            ? "text-[clamp(1.75rem,8vw,3rem)] text-paper"
            : "text-[clamp(1.5rem,7vw,2.5rem)] text-dim",
        )}
      >
        {paid ? t.success.booked : t.success.notLocked}
      </h1>
      <p className="relative mt-4 max-w-sm text-base leading-relaxed text-dim sm:mt-5 sm:text-lg">
        {paid && receipt ? t.success.holds : detail}
      </p>
      {paid && receipt ? (
        <p className="relative mt-2 max-w-sm text-sm font-medium text-signal">{receipt.when}</p>
      ) : null}
      {receipt ? (
        <div className="relative mt-8 w-full max-w-sm rounded-2xl border border-line bg-void-2 px-5 py-5 text-center">
          <p className="font-medium">{receipt.vendor}</p>
          <p className="mt-1 text-sm text-dim">{receipt.packageName}</p>
          <p className="mt-3 font-display text-2xl">{receipt.when}</p>
          <p className="mt-3 text-sm text-dim">
            {fill(t.success.depositPaid, { amount: receipt.deposit })}
          </p>
          {receipt.rest ? (
            <p className="text-sm text-dim">
              {receipt.restPaid
                ? t.manage.restPaid
                : fill(t.book.dueAt, { rest: receipt.rest })}
            </p>
          ) : (
            <p className="text-sm text-dim">{t.book.paidFull}</p>
          )}
          {receipt.location ? (
            <p className="mt-2 text-sm text-dim">{receipt.location}</p>
          ) : null}
          {receipt.seriesDates.length > 1 ? (
            <div className="mt-3 text-sm text-dim">
              <p className="font-medium text-paper">{t.success.series}</p>
              <ul className="mt-1 space-y-1">
                {receipt.seriesDates.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="relative mt-8 flex w-full max-w-xs flex-col gap-3">
        {receipt?.meetingUrl ? (
          <a
            href={receipt.meetingUrl}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 items-center justify-center rounded-full bg-paper px-6 text-sm font-medium text-void"
          >
            {t.success.join}
          </a>
        ) : null}
        {chatUrl ? (
          <a
            href={chatUrl}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 items-center justify-center rounded-full bg-paper px-6 text-sm font-medium text-void"
          >
            {t.success.chat}
          </a>
        ) : null}
        {calendarUrl ? (
          <a
            href={calendarUrl}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 items-center justify-center rounded-full border border-line px-6 text-sm hover:border-signal hover:text-signal"
          >
            {t.success.calendar}
          </a>
        ) : null}
        {calendarFile ? (
          <a
            href={calendarFile}
            download="held.ics"
            className="flex min-h-12 items-center justify-center rounded-full border border-line px-6 text-sm hover:border-signal hover:text-signal"
          >
            {t.success.calendarFile}
          </a>
        ) : null}
        {manageUrl ? (
          <Link
            href={manageUrl}
            className="flex min-h-12 items-center justify-center rounded-full border border-line px-6 text-sm hover:border-signal hover:text-signal"
          >
            {t.success.manage}
          </Link>
        ) : paid && receipt ? (
          <p className="text-sm leading-relaxed text-dim">{t.success.manageEmail}</p>
        ) : null}
        {page?.growth ? (
          <Link
            href="/me"
            className="flex min-h-12 items-center justify-center rounded-full border border-line px-6 text-sm hover:border-signal hover:text-signal"
          >
            {t.portal.yours}
          </Link>
        ) : null}
        {receipt && receipt.restAmount > 0 && !receipt.restPaid && receipt.token ? (
          <PayRestButton token={receipt.token} label={t.success.payRest} />
        ) : null}
        <Link
          href={`/book/${slug}`}
          className="flex min-h-12 items-center justify-center rounded-full border border-line px-6 text-sm hover:border-signal hover:text-signal"
        >
          {paid ? t.success.another : t.success.back}
        </Link>
      </div>
    </main>
  );
}
