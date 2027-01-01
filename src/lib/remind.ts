import { heldEmail, trialWarningMail } from "@/lib/email";
import { sendMail } from "@/lib/mail";
import { publicAppUrl } from "@/lib/origin";
import { createPortalToken } from "@/lib/portal";
import { escapeIlike } from "@/lib/security/sanitize";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isResendConfigured } from "@/lib/supabase/config";
import { formatMoney } from "@/lib/utils";
import { formatWhen } from "@/lib/when";
import { whatsappUrl } from "@/lib/whatsapp";
import { sendWhatsAppNotice } from "@/lib/whatsapp-cloud";
import { planHasGrowth, planHasMail, type PlanProfile } from "@/lib/plan";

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

async function settledOk(jobs: Array<Promise<unknown>>) {
  const r = await Promise.allSettled(jobs);
  return r.some((x) => x.status === "fulfilled") || jobs.length === 0;
}

function trackJob(job: Promise<unknown>) {
  return job.then((value) => {
    if (value === false) throw new Error("send failed");
    if (
      value &&
      typeof value === "object" &&
      "ok" in value &&
      (value as { ok?: boolean }).ok === false
    ) {
      throw new Error("send failed");
    }
    return value;
  });
}

async function pingClient(input: {
  email?: string | null;
  phone?: string | null;
  country: string;
  subject: string;
  text: string;
  html?: string;
  whatsapp?: boolean;
}) {
  const jobs: Array<Promise<unknown>> = [];
  if (input.whatsapp !== false) {
    jobs.push(
      trackJob(
        sendWhatsAppNotice({
          to: input.phone,
          country: input.country,
          kind: "reminder",
          text: input.text,
        }),
      ),
    );
  }
  if (isResendConfigured() && input.email) {
    jobs.push(
      trackJob(
        sendMail({
          to: input.email,
          subject: input.subject,
          text: input.text,
          html: input.html,
        }),
      ),
    );
  }
  return settledOk(jobs);
}

export async function sendUpcomingReminders() {
  const admin = createAdminSupabase();
  // Daily cron (Vercel Hobby allows once/day). Wide window so each booking
  // is eligible on at least one run; reminder_sent_at prevents duplicates.
  const from = new Date(Date.now() + 12 * HOUR).toISOString();
  const to = new Date(Date.now() + 60 * HOUR).toISOString();

  const { data, error } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, manage_token, meeting_url, meeting_passcode, services(name)",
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
        "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, manage_token, services(name)",
      )
      .eq("status", "confirmed")
      .is("reminder_sent_at", null)
      .gte("starts_at", from)
      .lte("starts_at", to)
      .limit(BATCH);
    if (!fallback.error) {
      return sendUpcomingFromRows(admin, fallback.data ?? []);
    }
    const legacy = await admin
      .from("bookings")
      .select(
        "id, vendor_id, customer_name, customer_email, customer_phone, starts_at, deposit_cents, services(name)",
      )
      .eq("status", "confirmed")
      .is("reminder_sent_at", null)
      .gte("starts_at", from)
      .lte("starts_at", to)
      .limit(BATCH);
    if (legacy.error) throw new Error(legacy.error.message);
    return sendUpcomingFromRows(admin, legacy.data ?? []);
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
    if (!planHasMail(studio)) {
      await admin
        .from("bookings")
        .update({ reminder_sent_at: new Date().toISOString() })
        .eq("id", row.id);
      continue;
    }
    const growth = planHasGrowth(studio);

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
    const joinUrl = ((row.meeting_url as string | null) || "").trim();
    const manageToken = ((row.manage_token as string | null) || "").trim();
    const manageUrl =
      manageToken && studio.slug
        ? `${publicAppUrl()}/book/${studio.slug}/manage/${manageToken}`
        : "";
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

    const jobs: Array<Promise<unknown>> = [];
    if (growth) {
      jobs.push(
        trackJob(
          sendWhatsAppNotice({
            to: row.customer_phone as string | null,
            country,
            kind: "reminder",
            text: line,
          }),
        ),
        trackJob(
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
        ),
      );
    }
    if (isResendConfigured() && row.customer_email) {
      const clientMail = heldEmail({
        subject: `Reminder: ${name} with ${studioName}`,
        preview: `${name} with ${studioName} is scheduled for ${when}.`,
        heading: "Upcoming booking",
        intro: `${clientName}, this is a reminder for your upcoming booking with ${studioName}. The deposit already holds the date.`,
        details: [
          { label: "Professional", value: studioName },
          { label: "Service", value: name },
          { label: "When", value: when },
          { label: "Deposit", value: amount },
          ...(joinUrl ? [{ label: "Join", value: joinUrl }] : []),
        ],
        ...(manageUrl
          ? { cta: { label: "Reschedule or cancel", href: manageUrl } }
          : {}),
        note: "If you can no longer attend, please reschedule or cancel in advance.",
      });
      jobs.push(
        trackJob(
          sendMail({
            to: row.customer_email as string,
            ...clientMail,
          }),
        ),
      );
    }

    try {
      const { data: vendorUser } = await admin.auth.admin.getUserById(
        row.vendor_id as string,
      );
      if (isResendConfigured() && vendorUser.user?.email) {
        jobs.push(
          trackJob(
            sendMail({
              to: vendorUser.user.email,
              ...heldEmail({
                subject: `Reminder: ${clientName}`,
                preview: `${clientName} is booked for ${when}.`,
                heading: "Upcoming booking",
                intro: `${clientName} is booked with you. The deposit already holds the date.`,
                details: [
                  { label: "Client", value: clientName },
                  { label: "Service", value: name },
                  { label: "When", value: when },
                  ...(joinUrl ? [{ label: "Join", value: joinUrl }] : []),
                  ...(remind ? [{ label: "WhatsApp", value: remind }] : []),
                ],
                cta: {
                  label: "Open bookings",
                  href: `${publicAppUrl()}/dashboard/bookings`,
                },
              }),
            }),
          ),
        );
      }
    } catch {
      // Mail to the professional can fail without blocking the client reminder.
    }

    const ok = await settledOk(jobs);
    if (!ok) continue;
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
    const follow = heldEmail({
      subject: `Thank you for visiting ${studioName}`,
      preview: `Thank you for your visit with ${studioName}. Book again when you are ready.`,
      heading: "Thank you for your visit",
      intro: `${clientName}, your visit with ${studioName} is complete. When you are ready for the next appointment, the booking page is open.`,
      details: [{ label: "All bookings", value: portalUrl }],
      cta: { label: `Book with ${studioName}`, href: pageUrl },
    });

    const ok = await pingClient({
      email: row.customer_email as string | null,
      phone: row.customer_phone as string | null,
      country: studio.country || "NG",
      ...follow,
    });
    if (!ok) continue;
    await admin
      .from("bookings")
      .update({ followup_sent_at: new Date().toISOString() })
      .eq("id", row.id);
    sent += 1;
  }
  return { sent };
}

/** Free and Pro: invite verified clients to rate a completed visit. */
export async function sendVisitReviewAsks() {
  const admin = createAdminSupabase();
  const from = new Date(Date.now() - 72 * HOUR).toISOString();
  const to = new Date(Date.now() - 12 * HOUR).toISOString();
  const { data, error } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, customer_name, customer_email, customer_phone, manage_token",
    )
    .eq("status", "completed")
    .is("review_asked_at", null)
    .gte("completed_at", from)
    .lte("completed_at", to)
    .limit(BATCH);

  if (error) return { sent: 0, skipped: true };

  const origin = publicAppUrl();
  const studios = new Map<string, Studio | null>();
  let sent = 0;
  for (const row of data ?? []) {
    const token = (row.manage_token as string | null) || "";
    if (!token) {
      await admin
        .from("bookings")
        .update({ review_asked_at: new Date().toISOString() })
        .eq("id", row.id);
      continue;
    }

    const { data: existing } = await admin
      .from("visit_reviews")
      .select("id")
      .eq("booking_id", row.id)
      .maybeSingle();
    if (existing) {
      await admin
        .from("bookings")
        .update({ review_asked_at: new Date().toISOString() })
        .eq("id", row.id);
      continue;
    }

    const studio = await loadStudio(admin, row.vendor_id as string, studios);
    if (!studio?.slug) continue;
    if (!planHasMail(studio)) {
      await admin
        .from("bookings")
        .update({ review_asked_at: new Date().toISOString() })
        .eq("id", row.id);
      continue;
    }

    const studioName = studio.display_name || "them";
    const clientName = (row.customer_name as string) || "there";
    const reviewUrl = `${origin}/book/${studio.slug}/review/${token}`;
    const mail = heldEmail({
      subject: `How was your visit with ${studioName}?`,
      preview: `Leave a quick star rating for ${studioName}.`,
      heading: "Share your experience",
      intro: `${clientName}, how was your visit with ${studioName}? Your rating appears on their booking page and helps other clients decide.`,
      cta: { label: "Leave a review", href: reviewUrl },
      note: "This link is private to your booking. One review per visit.",
    });

    const ok = await pingClient({
      email: row.customer_email as string | null,
      phone: row.customer_phone as string | null,
      country: studio.country || "NG",
      whatsapp: planHasGrowth(studio),
      ...mail,
    });
    if (!ok) continue;
    await admin
      .from("bookings")
      .update({ review_asked_at: new Date().toISOString() })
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
    if (!planHasMail(studio)) {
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
    const balance = heldEmail({
      subject: `Balance due: ${studioName}`,
      preview: `${rest} remains due before your booking on ${when}.`,
      heading: "Balance due",
      intro: `${clientName}, your booking with ${studioName} is in two days. The deposit holds the date. The remaining balance is still due.`,
      details: [
        { label: "Service", value: pack?.name || "Service" },
        { label: "When", value: when },
        { label: "Amount due", value: rest },
      ],
      cta: { label: "Pay remaining balance", href: payUrl },
    });

    const ok = await pingClient({
      email: row.customer_email as string | null,
      phone: row.customer_phone as string | null,
      country: studio.country || "NG",
      whatsapp: planHasGrowth(studio),
      ...balance,
    });
    if (!ok) continue;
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
    const winback = heldEmail({
      subject: `Book again with ${studioName}`,
      preview: `It has been a while since your last visit with ${studioName}.`,
      heading: "Ready when you are",
      intro: `${clientName}, it has been a while since your last visit with ${studioName}. When you would like to book again, the page is ready.`,
      details: [{ label: "All bookings", value: portalUrl }],
      cta: { label: `Book with ${studioName}`, href: pageUrl },
    });

    const ok = await pingClient({
      email,
      phone: row.customer_phone as string | null,
      country: studio.country || "NG",
      ...winback,
    });
    if (!ok) continue;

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

export async function sendTrialNotices() {
  if (!isResendConfigured()) return { sent: 0 };
  const admin = createAdminSupabase();
  const now = new Date();
  const horizon = new Date(now.getTime() + 7 * DAY).toISOString();
  const { data, error } = await admin
    .from("profiles")
    .select("id, display_name, plan_status, plan_expires_at, trial_notice_sent_at")
    .eq("plan_status", "trialing")
    .is("trial_notice_sent_at", null)
    .gt("plan_expires_at", now.toISOString())
    .lte("plan_expires_at", horizon)
    .limit(BATCH);

  if (error) return { sent: 0 };

  const origin = publicAppUrl();
  let sent = 0;
  for (const row of data ?? []) {
    const { data: userData } = await admin.auth.admin.getUserById(row.id as string);
    const email = userData.user?.email;
    if (!email) continue;
    const daysLeft = Math.max(
      1,
      Math.ceil(
        (new Date(row.plan_expires_at as string).getTime() - now.getTime()) /
          DAY,
      ),
    );
    const mail = trialWarningMail({
      name: (row.display_name as string) || "there",
      daysLeft,
      billingUrl: `${origin}/dashboard/billing`,
    });
    try {
      await sendMail({ to: email, ...mail });
    } catch {
      continue;
    }
    const stamp = await admin
      .from("profiles")
      .update({
        trial_notice_sent_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .is("trial_notice_sent_at", null);
    if (stamp.error) continue;
    sent += 1;
  }
  return { sent };
}

export async function runBookingAutomations() {
  const reminders = await sendUpcomingReminders();
  const followups = await skipIfMissing(sendCompleteFollowups);
  const reviews = await skipIfMissing(sendVisitReviewAsks);
  const balances = await skipIfMissing(sendBalanceReminders);
  const winbacks = await skipIfMissing(sendWinbacks);
  const trials = await skipIfMissing(sendTrialNotices);
  return {
    reminders: reminders.sent,
    followups: followups.sent,
    reviews: reviews.sent,
    balances: balances.sent,
    winbacks: winbacks.sent,
    trials: trials.sent,
  };
}
