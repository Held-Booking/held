import { heldEmail } from "@/lib/email";
import { parseStoredIntake } from "@/lib/intake";
import { sendMail } from "@/lib/mail";
import { publicAppUrl } from "@/lib/origin";
import { createPortalToken } from "@/lib/portal";
import { planHasGrowth } from "@/lib/plan";
import { formatMoney } from "@/lib/utils";
import { whatsappUrl } from "@/lib/whatsapp";
import { sendWhatsAppNotice } from "@/lib/whatsapp-cloud";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isResendConfigured } from "@/lib/supabase/config";
import { formatWhen } from "@/lib/when";

export async function notifyBooking(bookingId: string) {
  const admin = createAdminSupabase();
  const selects = [
    "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, manage_token, intake, meeting_url, meeting_passcode, series_id, services(name)",
    "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, manage_token, intake, meeting_url, meeting_passcode, services(name)",
    "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, manage_token, intake, services(name)",
    "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, manage_token, services(name)",
    "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, services(name)",
  ];

  let claimed: Record<string, unknown> | null = null;
  for (const select of selects) {
    const result = await admin
      .from("bookings")
      .update({ notified_at: new Date().toISOString() })
      .eq("id", bookingId)
      .is("notified_at", null)
      .select(select)
      .maybeSingle();
    if (!result.error) {
      claimed = result.data as Record<string, unknown> | null;
      break;
    }
  }

  if (!claimed) return;

  const studioSelects = [
    "id, display_name, slug, timezone, currency, country, whatsapp, plan_status, plan_expires_at, plan_tier",
    "id, display_name, slug, timezone, currency, country, whatsapp, plan_status, plan_expires_at",
    "id, display_name, slug, timezone, currency, country, whatsapp",
  ];
  let studio: Record<string, unknown> | null = null;
  for (const select of studioSelects) {
    const result = await admin
      .from("profiles")
      .select(select)
      .eq("id", claimed.vendor_id)
      .maybeSingle();
    if (result.error || !result.data) continue;
    studio = result.data as unknown as Record<string, unknown>;
    break;
  }

  if (!studio) return;

  const service = claimed.services as { name?: string } | { name?: string }[] | null;
  const packageName = Array.isArray(service)
    ? service[0]?.name
    : service?.name;
  const timezone = (studio.timezone as string) || "Africa/Lagos";
  const currency = (studio.currency as string) || "NGN";
  const country = (studio.country as string) || "NG";
  const when = formatWhen(claimed.starts_at as string, timezone);
  const amount = formatMoney((claimed.deposit_cents as number) / 100, currency);
  const studioName = (studio.display_name as string) || "them";
  const clientName = (claimed.customer_name as string) || "there";
  const origin = publicAppUrl();
  const pageUrl = `${origin}/book/${studio.slug}`;
  const token = claimed.manage_token as string | null | undefined;
  const manageUrl = token
    ? `${origin}/book/${studio.slug}/manage/${token}`
    : pageUrl;
  let portalUrl = "";
  const growth = planHasGrowth(studio);
  const clientEmail = (claimed.customer_email as string | null) || "";
  if (growth && clientEmail.includes("@")) {
    const portalToken = await createPortalToken(clientEmail);
    portalUrl = portalToken ? `${origin}/me/s/${portalToken}` : `${origin}/me`;
  }

  const seriesId = (claimed.series_id as string | null | undefined) ?? null;
  let seriesLines: string[] = [];
  if (seriesId) {
    const { data: members } = await admin
      .from("bookings")
      .select("starts_at, status")
      .eq("series_id", seriesId)
      .order("starts_at", { ascending: true });
    const dates = (members ?? [])
      .filter((row) => row.status !== "cancelled")
      .map((row) => formatWhen(row.starts_at as string, timezone));
    if (dates.length > 1) {
      seriesLines = ["", "The series", ...dates];
    }
  }
  const joinUrl = ((claimed.meeting_url as string | null) || "").trim();
  const studioChat = whatsappUrl(
    studio.whatsapp as string | null,
    `Hi ${studioName}, I just booked ${packageName ?? "a slot"} for ${when}.`,
    country,
  );
  const clientChat = whatsappUrl(
    claimed.customer_phone as string | null,
    `Hi ${clientName}, your ${packageName ?? "booking"} is held for ${when}. The deposit is in.`,
    country,
  );

  const waJobs: Array<Promise<unknown>> = [
    sendWhatsAppNotice({
      to: studio.whatsapp as string | null,
      country,
      kind: "booking",
      text: [
        `Held: ${clientName} paid ${amount} for ${packageName ?? "a booking"} on ${when}.`,
        joinUrl ? `Join: ${joinUrl}` : "",
        seriesLines.length ? seriesLines.slice(2).join("; ") : "",
      ]
        .filter(Boolean)
        .join(" "),
    }),
    sendWhatsAppNotice({
      to: claimed.customer_phone as string | null,
      country,
      kind: "booking",
      text: [
        `Hi ${clientName}, your ${packageName ?? "booking"} with ${studioName} is held for ${when}. Deposit ${amount} is in.`,
        joinUrl ? `Join: ${joinUrl}` : "",
        seriesLines.length ? `Series: ${seriesLines.slice(2).join("; ")}` : "",
      ]
        .filter(Boolean)
        .join(" "),
    }),
  ];

  if (!isResendConfigured()) {
    await Promise.allSettled(waJobs);
    return;
  }

  let vendorEmail: string | undefined;
  try {
    const { data: vendorUser } = await admin.auth.admin.getUserById(
      claimed.vendor_id as string,
    );
    vendorEmail = vendorUser.user?.email;
  } catch {
    vendorEmail = undefined;
  }

  const jobs: Array<Promise<unknown>> = [];

  if (claimed.customer_email) {
    const clientMail = heldEmail({
      subject: `Booking confirmed: ${studioName}`,
      preview: `Your booking with ${studioName} is confirmed. The deposit holds the date.`,
      heading: "Booking confirmed",
      intro: `${clientName}, your deposit has been received. Your booking with ${studioName} is confirmed.`,
      details: [
        { label: "Professional", value: studioName },
        { label: "Service", value: packageName ?? "Service" },
        { label: "When", value: when },
        { label: "Deposit", value: amount },
        ...(joinUrl ? [{ label: "Join", value: joinUrl }] : []),
        ...(((claimed.meeting_passcode as string | null) || "").trim()
          ? [{ label: "Passcode", value: String(claimed.meeting_passcode) }]
          : []),
        ...(seriesLines.length > 2
          ? [{ label: "Series dates", value: seriesLines.slice(2).join(" · ") }]
          : []),
        ...(portalUrl ? [{ label: "All bookings", value: portalUrl }] : []),
        studioChat
          ? { label: "WhatsApp", value: studioChat }
          : { label: "Booking page", value: pageUrl },
      ],
      cta: { label: "Reschedule or cancel", href: manageUrl },
      note: "Please arrive on time. Use the button above if you need to change or cancel.",
    });
    jobs.push(
      sendMail({
        to: claimed.customer_email as string,
        ...clientMail,
      }),
    );
  }

  if (vendorEmail) {
    const intakeLines = parseStoredIntake(claimed.intake).map(
      (item) => `${item.label}: ${item.value}`,
    );
    const vendorMail = heldEmail({
      subject: `New booking: ${clientName}`,
      preview: `${clientName} paid a deposit for ${packageName ?? "a booking"}.`,
      heading: "New booking",
      intro: `${clientName} paid a deposit. The date is held.`,
      details: [
        { label: "Service", value: packageName ?? "Service" },
        { label: "When", value: when },
        { label: "Deposit", value: amount },
        ...(joinUrl ? [{ label: "Join", value: joinUrl }] : []),
        ...(claimed.customer_email
          ? [{ label: "Email", value: String(claimed.customer_email) }]
          : []),
        ...(claimed.customer_phone
          ? [{ label: "Phone", value: String(claimed.customer_phone) }]
          : []),
        ...intakeLines.map((line) => {
          const [label, ...rest] = line.split(": ");
          return { label: label || "Note", value: rest.join(": ") };
        }),
        ...(seriesLines.length > 2
          ? [{ label: "Series dates", value: seriesLines.slice(2).join(" · ") }]
          : []),
        ...(clientChat ? [{ label: "WhatsApp", value: clientChat }] : []),
      ],
      cta: { label: "Open bookings", href: `${origin}/dashboard/bookings` },
    });
    jobs.push(
      sendMail({
        to: vendorEmail,
        ...vendorMail,
      }),
    );
  }

  const mailJobs = [...waJobs, ...jobs];
  if (mailJobs.length === 0) return;

  const results = await Promise.allSettled(mailJobs);
  const anyOk = results.some((result) => {
    if (result.status !== "fulfilled") return false;
    const value = result.value;
    if (value === false) return false;
    if (
      value &&
      typeof value === "object" &&
      "ok" in value &&
      (value as { ok?: boolean }).ok === false
    ) {
      return false;
    }
    return true;
  });

  // Claim stamped notified_at before send. Release on total failure so retry can run.
  if (!anyOk) {
    await admin
      .from("bookings")
      .update({ notified_at: null })
      .eq("id", bookingId);
  }
}
