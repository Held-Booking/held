import { sendMail } from "@/lib/mail";
import { publicAppUrl } from "@/lib/origin";
import { createPortalToken } from "@/lib/portal";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isResendConfigured } from "@/lib/supabase/config";
import { formatMoney } from "@/lib/utils";
import { formatWhen } from "@/lib/when";
import { whatsappUrl } from "@/lib/whatsapp";
import { sendWhatsAppNotice } from "@/lib/whatsapp-cloud";
import { meetingMailLines } from "@/lib/meeting-kind";
import { planHasGrowth, type PlanProfile } from "@/lib/plan";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const BATCH = 200;

type Admin = ReturnType<typeof createAdminSupabase>;

type Studio = {
  display_name: string | null;
  slug: string | null;
  timezone: string | null;
  currency: string | null;
  country: string | null;
  whatsapp: string | null;
  plan_status?: string | null;
  plan_expires_at?: string | null;
  plan_tier?: string | null;
} & PlanProfile;

function packageName(row: { services?: unknown }) {
  const service = row.services as { name?: string } | { name?: string }[] | null;
  const name = Array.isArray(service) ? service[0]?.name : service?.name;
  return name || "Package";
}

function emailKey(raw: string | null | undefined) {
  return (raw ?? "").trim().toLowerCase();
}

function escapeIlike(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

async function loadStudio(admin: Admin, vendorId: string, cache: Map<string, Studio | null>) {
  if (cache.has(vendorId)) return cache.get(vendorId) ?? null;
  const selects = [
    "display_name, slug, timezone, currency, country, whatsapp, plan_status, plan_expires_at, plan_tier",
    "display_name, slug, timezone, currency, country, whatsapp, plan_status, plan_expires_at",
    "display_name, slug, timezone, currency, country, whatsapp",
  ];
  let studio: Studio | null = null;
  for (const select of selects) {
    const result = await admin
      .from("profiles")
      .select(select)
      .eq("id", vendorId)
      .maybeSingle();
    if (result.error) continue;
    studio = (result.data as Studio | null) ?? null;
    break;
  }
  cache.set(vendorId, studio);
  return studio;
}

async function portalLine(email: string | null | undefined, origin: string) {
  const key = emailKey(email);
  if (!key) return `${origin}/me`;
  const token = await createPortalToken(key);
  return token ? `${origin}/me/s/${token}` : `${origin}/me`;
}

async function pingClient(input: {
  email?: string | null;
  phone?: string | null;
  country: string;
  subject: string;
  text: string;
}) {
  const jobs: Array<Promise<unknown>> = [
    sendWhatsAppNotice({
      to: input.phone,
      country: input.country,
      kind: "reminder",
      text: input.text,
    }),
  ];
  if (isResendConfigured() && input.email) {
    jobs.push(
      sendMail({
        to: input.email,
        subject: input.subject,
        text: input.text,
      }),
    );
  }
  await Promise.allSettled(jobs);
}

export async function sendUpcomingReminders() {
  const admin = createAdminSupabase();
  const from = new Date(Date.now() + 18 * HOUR).toISOString();
  const to = new Date(Date.now() + 42 * HOUR).toISOString();

  const { data, error } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, meeting_url, meeting_passcode, services(name)",
    )
    .eq("status", "confirmed")
    .is("reminder_sent_at", null)
    .gte("starts_at", from)
    .lte("starts_at", to)
    .limit(BATCH);

  if (error) {
    const fallback = await admin
      .from("bookings")
      .select(
        "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, services(name)",
      )
      .eq("status", "confirmed")
      .is("reminder_sent_at", null)
      .gte("starts_at", from)
      .lte("starts_at", to)
      .limit(BATCH);
    if (fallback.error) throw new Error(fallback.error.message);
    return sendUpcomingFromRows(admin, fallback.data ?? []);
  }

  return sendUpcomingFromRows(admin, data ?? []);
}

async function sendUpcomingFromRows(
  admin: ReturnType<typeof createAdminSupabase>,
  data: Array<Record<string, unknown>>,
) {

  const studios = new Map<string, Studio | null>();
  let sent = 0;
  for (const row of data ?? []) {
    const studio = await loadStudio(admin, row.vendor_id as string, studios);
    if (!studio) continue;
    if (!planHasGrowth(studio)) {
      await admin
        .from("bookings")
        .update({ reminder_sent_at: new Date().toISOString() })
        .eq("id", row.id);
      continue;
    }

    const name = packageName(row);
    const timezone = studio.timezone || "Africa/Lagos";
    const when = formatWhen(row.starts_at as string, timezone);
    const amount = formatMoney(
      (row.deposit_cents as number) / 100,
      studio.currency || "NGN",
    );
    const studioName = studio.display_name || "them";
    const clientName = (row.customer_name as string) || "there";
    const country = studio.country || "NG";
    const join = meetingMailLines(
      row.meeting_url as string | null,
      row.meeting_passcode as string | null,
    );
    const joinUrl = ((row.meeting_url as string | null) || "").trim();
    const line = [
      `Hi ${clientName}, reminder: ${name} with ${studioName} is ${when}. The deposit already holds the date.`,
      joinUrl ? `Join: ${joinUrl}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    const remind = whatsappUrl(
      row.customer_phone as string | null,
      line,
      country,
    );

    const jobs: Array<Promise<unknown>> = [
      sendWhatsAppNotice({
        to: row.customer_phone as string | null,
        country,
        kind: "reminder",
        text: line,
      }),
      sendWhatsAppNotice({
        to: studio.whatsapp,
        country,
        kind: "reminder",
        text: [
          `Held reminder: ${clientName} is booked for ${when} (${name}).`,
          joinUrl ? `Join: ${joinUrl}` : "",
        ]
          .filter(Boolean)
          .join(" "),
      }),
    ];
    if (isResendConfigured() && row.customer_email) {
      jobs.push(
        sendMail({
          to: row.customer_email as string,
          subject: `Reminder: ${name} with ${studioName}`,
          text: [
            `${clientName}, this is your reminder.`,
            "",
            studioName,
            name,
            when,
            `Deposit ${amount}`,
            ...join,
            "",
            "The date is already held.",
          ].join("\n"),
        }),
      );
    }

    try {
      const { data: vendorUser } = await admin.auth.admin.getUserById(
        row.vendor_id as string,
      );
      if (isResendConfigured() && vendorUser.user?.email) {
        jobs.push(
          sendMail({
            to: vendorUser.user.email,
            subject: `Reminder due: ${clientName}`,
            text: [
              `${clientName} is booked for ${when}.`,
              name,
              joinUrl ? `Join: ${joinUrl}` : "",
              remind ? `Send WhatsApp: ${remind}` : "",
            ]
              .filter(Boolean)
              .join("\n"),
          }),
        );
      }
    } catch {
      // Mail to the professional can fail without blocking the client reminder.
    }

    await Promise.allSettled(jobs);
    await admin
      .from("bookings")
      .update({ reminder_sent_at: new Date().toISOString() })
      .eq("id", row.id);
    sent += 1;
  }

  return { sent };
}

export async function sendCompleteFollowups() {
  const admin = createAdminSupabase();
  const from = new Date(Date.now() - 48 * HOUR).toISOString();
  const to = new Date(Date.now() - 24 * HOUR).toISOString();
  const { data, error } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, customer_name, customer_email, customer_phone, services(name)",
    )
    .eq("status", "completed")
    .is("followup_sent_at", null)
    .gte("completed_at", from)
    .lte("completed_at", to)
    .limit(BATCH);

  if (error) return { sent: 0, skipped: true };

  const origin = publicAppUrl();
  const studios = new Map<string, Studio | null>();
  let sent = 0;
  for (const row of data ?? []) {
    const studio = await loadStudio(admin, row.vendor_id as string, studios);
    if (!studio?.slug) continue;
    if (!planHasGrowth(studio)) {
      await admin
        .from("bookings")
        .update({ followup_sent_at: new Date().toISOString() })
        .eq("id", row.id);
      continue;
    }
    const studioName = studio.display_name || "them";
    const clientName = (row.customer_name as string) || "there";
    const pageUrl = `${origin}/book/${studio.slug}`;
    const portalUrl = await portalLine(row.customer_email as string | null, origin);
    const text = [
      `${clientName}, thank you for coming in.`,
      "",
      `Book again with ${studioName} when you are ready.`,
      pageUrl,
      "",
      `Your bookings: ${portalUrl}`,
    ].join("\n");

    await pingClient({
      email: row.customer_email as string | null,
      phone: row.customer_phone as string | null,
      country: studio.country || "NG",
      subject: `Book again with ${studioName}`,
      text,
    });
    await admin
      .from("bookings")
      .update({ followup_sent_at: new Date().toISOString() })
      .eq("id", row.id);
    sent += 1;
  }
  return { sent };
}

export async function sendBalanceReminders() {
  const admin = createAdminSupabase();
  const from = new Date(Date.now() + 40 * HOUR).toISOString();
  const to = new Date(Date.now() + 64 * HOUR).toISOString();
  const { data, error } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, manage_token, services(name, price_cents)",
    )
    .eq("status", "confirmed")
    .is("balance_paid_at", null)
    .is("balance_reminded_at", null)
    .gte("starts_at", from)
    .lte("starts_at", to)
    .limit(BATCH);

  if (error) return { sent: 0, skipped: true };

  const origin = publicAppUrl();
  const studios = new Map<string, Studio | null>();
  let sent = 0;
  for (const row of data ?? []) {
    const service = row.services as
      | { name?: string; price_cents?: number }
      | { name?: string; price_cents?: number }[]
      | null;
    const pack = Array.isArray(service) ? service[0] : service;
    const restCents = Math.max(
      0,
      (pack?.price_cents ?? 0) - (row.deposit_cents as number),
    );
    if (restCents < 1) continue;

    const studio = await loadStudio(admin, row.vendor_id as string, studios);
    if (!studio?.slug) continue;
    if (!planHasGrowth(studio)) {
      await admin
        .from("bookings")
        .update({ balance_reminded_at: new Date().toISOString() })
        .eq("id", row.id);
      continue;
    }
    const timezone = studio.timezone || "Africa/Lagos";
    const when = formatWhen(row.starts_at as string, timezone);
    const rest = formatMoney(restCents / 100, studio.currency || "NGN");
    const studioName = studio.display_name || "them";
    const clientName = (row.customer_name as string) || "there";
    const token = (row.manage_token as string | null) || "";
    const payUrl = token
      ? `${origin}/book/${studio.slug}/manage/${token}`
      : `${origin}/book/${studio.slug}`;
    const text = [
      `${clientName}, ${studioName} is in two days.`,
      "",
      pack?.name || "Package",
      when,
      `${rest} is still due.`,
      "",
      `Pay the rest: ${payUrl}`,
    ].join("\n");

    await pingClient({
      email: row.customer_email as string | null,
      phone: row.customer_phone as string | null,
      country: studio.country || "NG",
      subject: `Balance due before ${studioName}`,
      text,
    });
    await admin
      .from("bookings")
      .update({ balance_reminded_at: new Date().toISOString() })
      .eq("id", row.id);
    sent += 1;
  }
  return { sent };
}

export async function sendWinbacks() {
  const admin = createAdminSupabase();
  const from = new Date(Date.now() - 63 * DAY).toISOString();
  const to = new Date(Date.now() - 60 * DAY).toISOString();
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, services(name)",
    )
    .in("status", ["confirmed", "completed"])
    .not("customer_email", "is", null)
    .gte("starts_at", from)
    .lte("starts_at", to)
    .order("starts_at", { ascending: false })
    .limit(BATCH);

  if (error) return { sent: 0, skipped: true };

  const origin = publicAppUrl();
  const studios = new Map<string, Studio | null>();
  const seen = new Set<string>();
  let sent = 0;

  for (const row of data ?? []) {
    const email = emailKey(row.customer_email as string | null);
    const vendorId = row.vendor_id as string;
    if (!email) continue;
    const key = `${vendorId}:${email}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const match = escapeIlike(email);
    const { data: later } = await admin
      .from("bookings")
      .select("id")
      .eq("vendor_id", vendorId)
      .ilike("customer_email", match)
      .in("status", ["confirmed", "completed"])
      .gt("starts_at", row.starts_at as string)
      .limit(1);
    if (later?.[0]) continue;

    const { data: upcoming } = await admin
      .from("bookings")
      .select("id")
      .eq("vendor_id", vendorId)
      .ilike("customer_email", match)
      .eq("status", "confirmed")
      .gt("starts_at", now)
      .limit(1);
    if (upcoming?.[0]) continue;

    const { data: prior, error: winError } = await admin
      .from("client_winbacks")
      .select("sent_at")
      .eq("vendor_id", vendorId)
      .eq("customer_email", email)
      .maybeSingle();
    if (winError) return { sent, skipped: true };
    if (
      prior?.sent_at &&
      new Date(prior.sent_at as string).getTime() >=
        new Date(row.starts_at as string).getTime()
    ) {
      continue;
    }

    const studio = await loadStudio(admin, vendorId, studios);
    if (!studio?.slug) continue;
    if (!planHasGrowth(studio)) {
      const { error: stampError } = await admin.from("client_winbacks").upsert({
        vendor_id: vendorId,
        customer_email: email,
        sent_at: new Date().toISOString(),
      });
      if (stampError) return { sent, skipped: true };
      continue;
    }
    const studioName = studio.display_name || "them";
    const clientName = (row.customer_name as string) || "there";
    const pageUrl = `${origin}/book/${studio.slug}`;
    const portalUrl = await portalLine(email, origin);
    const text = [
      `${clientName}, it has been a while since your last visit with ${studioName}.`,
      "",
      "The page is open when you want the next date.",
      pageUrl,
      "",
      `Your bookings: ${portalUrl}`,
    ].join("\n");

    await pingClient({
      email,
      phone: row.customer_phone as string | null,
      country: studio.country || "NG",
      subject: `Book again with ${studioName}`,
      text,
    });

    const { error: stampError } = await admin.from("client_winbacks").upsert({
      vendor_id: vendorId,
      customer_email: email,
      sent_at: new Date().toISOString(),
    });
    if (stampError) return { sent, skipped: true };
    sent += 1;
  }
  return { sent };
}

async function skipIfMissing(job: () => Promise<{ sent: number }>) {
  try {
    return await job();
  } catch {
    return { sent: 0 };
  }
}

export async function runBookingAutomations() {
  const reminders = await sendUpcomingReminders();
  const followups = await skipIfMissing(sendCompleteFollowups);
  const balances = await skipIfMissing(sendBalanceReminders);
  const winbacks = await skipIfMissing(sendWinbacks);
  return {
    reminders: reminders.sent,
    followups: followups.sent,
    balances: balances.sent,
    winbacks: winbacks.sent,
  };
}
