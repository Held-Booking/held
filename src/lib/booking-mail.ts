import { heldEmail } from "@/lib/email";
import { sendMail } from "@/lib/mail";
import { publicAppUrl } from "@/lib/origin";
import { formatMoney } from "@/lib/utils";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isResendConfigured } from "@/lib/supabase/config";
import { formatWhen } from "@/lib/when";

type BookingMailContext = {
  clientName: string;
  clientEmail: string | null;
  packageName: string;
  when: string;
  previousWhen?: string;
  currency: string;
  depositAmount: string;
  balanceAmount?: string;
  manageUrl: string;
  pageUrl: string;
  studioName: string;
  vendorEmail?: string;
};

async function loadBookingMailContext(
  bookingId: string,
  opts?: { previousStartsAt?: string },
): Promise<BookingMailContext | null> {
  const admin = createAdminSupabase();
  const selects = [
    "id, vendor_id, customer_name, customer_email, starts_at, deposit_cents, manage_token, services(name, price_cents)",
    "id, vendor_id, customer_name, customer_email, starts_at, deposit_cents, manage_token, services(name)",
  ];

  let booking: Record<string, unknown> | null = null;
  for (const select of selects) {
    const result = await admin
      .from("bookings")
      .select(select)
      .eq("id", bookingId)
      .maybeSingle();
    if (!result.error) {
      booking = result.data as Record<string, unknown> | null;
      break;
    }
  }
  if (!booking) return null;

  const { data: studio } = await admin
    .from("profiles")
    .select("id, display_name, slug, timezone, currency")
    .eq("id", booking.vendor_id as string)
    .maybeSingle();
  if (!studio?.slug) return null;

  const service = booking.services as
    | { name?: string; price_cents?: number }
    | { name?: string; price_cents?: number }[]
    | null;
  const pack = Array.isArray(service) ? service[0] : service;
  const timezone = (studio.timezone as string) || "Africa/Lagos";
  const currency = (studio.currency as string) || "NGN";
  const origin = publicAppUrl();
  const pageUrl = `${origin}/book/${studio.slug}`;
  const token = booking.manage_token as string | null;
  const manageUrl = token
    ? `${origin}/book/${studio.slug}/manage/${token}`
    : pageUrl;

  let vendorEmail: string | undefined;
  try {
    const { data } = await admin.auth.admin.getUserById(
      booking.vendor_id as string,
    );
    vendorEmail = data.user?.email;
  } catch {
    vendorEmail = undefined;
  }

  const deposit = Number(booking.deposit_cents ?? 0);
  const price = Number(pack?.price_cents ?? 0);
  const rest = Math.max(0, price - deposit);

  return {
    clientName: (booking.customer_name as string) || "there",
    clientEmail: (booking.customer_email as string | null) || null,
    packageName: pack?.name || "Service",
    when: formatWhen(booking.starts_at as string, timezone),
    previousWhen: opts?.previousStartsAt
      ? formatWhen(opts.previousStartsAt, timezone)
      : undefined,
    currency,
    depositAmount: formatMoney(deposit / 100, currency),
    balanceAmount: rest > 0 ? formatMoney(rest / 100, currency) : undefined,
    manageUrl,
    pageUrl,
    studioName: (studio.display_name as string) || "your professional",
    vendorEmail,
  };
}

export async function notifyBookingCancelled(bookingId: string) {
  if (!isResendConfigured()) return;
  const ctx = await loadBookingMailContext(bookingId);
  if (!ctx) return;
  const jobs: Array<Promise<unknown>> = [];

  if (ctx.clientEmail) {
    jobs.push(
      sendMail({
        to: ctx.clientEmail,
        ...heldEmail({
          subject: `Booking cancelled: ${ctx.studioName}`,
          preview: `Your booking with ${ctx.studioName} has been cancelled.`,
          heading: "Booking cancelled",
          intro: `${ctx.clientName}, your booking with ${ctx.studioName} has been cancelled.`,
          details: [
            { label: "Professional", value: ctx.studioName },
            { label: "Service", value: ctx.packageName },
            { label: "Original time", value: ctx.when },
          ],
          cta: { label: "Book another time", href: ctx.pageUrl },
          note: "If a deposit was paid, contact the professional regarding any refund under their cancellation terms.",
        }),
      }),
    );
  }

  if (ctx.vendorEmail) {
    jobs.push(
      sendMail({
        to: ctx.vendorEmail,
        ...heldEmail({
          subject: `Booking cancelled: ${ctx.clientName}`,
          preview: `${ctx.clientName}'s booking for ${ctx.when} was cancelled.`,
          heading: "Booking cancelled",
          intro: `The booking for ${ctx.clientName} has been cancelled.`,
          details: [
            { label: "Client", value: ctx.clientName },
            { label: "Service", value: ctx.packageName },
            { label: "Original time", value: ctx.when },
          ],
          cta: {
            label: "Open bookings",
            href: `${publicAppUrl()}/dashboard/bookings`,
          },
        }),
      }),
    );
  }

  await Promise.allSettled(jobs);
}

export async function notifyBookingRescheduled(
  bookingId: string,
  previousStartsAt: string,
) {
  if (!isResendConfigured()) return;
  const ctx = await loadBookingMailContext(bookingId, { previousStartsAt });
  if (!ctx) return;
  const jobs: Array<Promise<unknown>> = [];

  if (ctx.clientEmail) {
    jobs.push(
      sendMail({
        to: ctx.clientEmail,
        ...heldEmail({
          subject: `Booking updated: ${ctx.studioName}`,
          preview: `Your booking with ${ctx.studioName} has a new time.`,
          heading: "Booking rescheduled",
          intro: `${ctx.clientName}, your booking with ${ctx.studioName} has been moved to a new time.`,
          details: [
            { label: "Professional", value: ctx.studioName },
            { label: "Service", value: ctx.packageName },
            ...(ctx.previousWhen
              ? [{ label: "Previous time", value: ctx.previousWhen }]
              : []),
            { label: "New time", value: ctx.when },
          ],
          cta: { label: "View booking", href: ctx.manageUrl },
        }),
      }),
    );
  }

  if (ctx.vendorEmail) {
    jobs.push(
      sendMail({
        to: ctx.vendorEmail,
        ...heldEmail({
          subject: `Booking rescheduled: ${ctx.clientName}`,
          preview: `${ctx.clientName} is now booked for ${ctx.when}.`,
          heading: "Booking rescheduled",
          intro: `${ctx.clientName}'s booking has been moved to a new time.`,
          details: [
            { label: "Client", value: ctx.clientName },
            { label: "Service", value: ctx.packageName },
            ...(ctx.previousWhen
              ? [{ label: "Previous time", value: ctx.previousWhen }]
              : []),
            { label: "New time", value: ctx.when },
          ],
          cta: {
            label: "Open bookings",
            href: `${publicAppUrl()}/dashboard/bookings`,
          },
        }),
      }),
    );
  }

  await Promise.allSettled(jobs);
}

export async function notifyBalancePaid(
  bookingId: string,
  amountCents?: number,
) {
  if (!isResendConfigured()) return;
  const ctx = await loadBookingMailContext(bookingId);
  if (!ctx?.clientEmail) return;

  const paidLabel =
    typeof amountCents === "number" && amountCents > 0
      ? formatMoney(amountCents / 100, ctx.currency)
      : ctx.balanceAmount;

  await sendMail({
    to: ctx.clientEmail,
    ...heldEmail({
      subject: `Payment received: ${ctx.studioName}`,
      preview: `Your remaining balance for ${ctx.studioName} has been received.`,
      heading: "Balance paid",
      intro: `${ctx.clientName}, we received the remaining balance for your booking with ${ctx.studioName}.`,
      details: [
        { label: "Professional", value: ctx.studioName },
        { label: "Service", value: ctx.packageName },
        { label: "When", value: ctx.when },
        ...(paidLabel ? [{ label: "Amount paid", value: paidLabel }] : []),
      ],
      cta: { label: "View booking", href: ctx.manageUrl },
    }),
  });
}
