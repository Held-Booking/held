import { unstable_cache } from "next/cache";
import { cache } from "react";
import { DEMO_NAME, DEMO_SLUG, DEMO_TIMEZONE } from "@/lib/constants";
import { PAYSTACK_COUNTRIES, paymentsReady } from "@/lib/gateways";
import { parseIntakeFields, type IntakeField } from "@/lib/intake";
import { parseListingKind, type ListingKind } from "@/lib/listing-kind";
import { parseMeetingKind, type MeetingKind } from "@/lib/meeting-kind";
import {
  isRepeating,
  parseRepeatCount,
  parseRepeatKind,
  type RepeatKind,
} from "@/lib/series-kind";
import { effectivePlanTier, planHasGrowth, planIsLive } from "@/lib/plan";
import { formatDuration, upcomingOpenDays } from "@/lib/schedule";
import { normalizeStorefront, type Storefront } from "@/lib/storefront";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { createPublicSupabase } from "@/lib/supabase/public";
import { summarizeVisitRatings } from "@/lib/visit-reviews";

export type VendorPagePackage = {
  id: string;
  name: string;
  detail: string;
  durationMin: number;
  price: number;
  depositPercent: number;
  depositShortLeadPercent: number | null;
  shortLeadDays: number | null;
  depositReturningPercent: number | null;
  depositPeakPercent: number | null;
  note: string;
  location: string;
  sessionCount: number;
  categoryId: string | null;
  listingKind: ListingKind;
  intake: IntakeField[];
  meetingKind: MeetingKind | null;
  repeatKind: RepeatKind | null;
  repeatCount: number;
};

export type VendorPageCategory = {
  id: string;
  name: string;
  icon: string;
};

export type VendorPageDay = {
  id: string;
  label: string;
};

export type VendorPage = {
  slug: string;
  name: string;
  blurb: string;
  photo: string | null;
  packages: VendorPagePackage[];
  categories: VendorPageCategory[];
  days: VendorPageDay[];
  timezone: string;
  currency: string;
  country: string;
  whatsapp: string | null;
  isDemo: boolean;
  paymentsOn: boolean;
  bankReady: boolean;
  planLive: boolean;
  growth: boolean;
  showHeldMark: boolean;
  storefront: Storefront;
  /** Published client visit ratings (Fresha / Square style average). */
  rating: { average: number; count: number } | null;
};

const DEMO_PACKAGES: VendorPagePackage[] = [
  {
    id: "full",
    name: "Session",
    detail: "2 hours",
    durationMin: 120,
    price: 15000,
    depositPercent: 30,
    depositShortLeadPercent: null,
    shortLeadDays: null,
    depositReturningPercent: null,
    depositPeakPercent: null,
    note: "",
    location: "",
    sessionCount: 1,
    categoryId: null,
    listingKind: "appointment",
    intake: [
      {
        id: "cover",
        label: "What are we covering?",
        type: "text",
        required: false,
        options: [],
      },
    ],
    meetingKind: null,
    repeatKind: null,
    repeatCount: 1,
  },
  {
    id: "half",
    name: "Consult",
    detail: "45 min",
    durationMin: 45,
    price: 8000,
    depositPercent: 30,
    depositShortLeadPercent: null,
    shortLeadDays: null,
    depositReturningPercent: null,
    depositPeakPercent: null,
    note: "",
    location: "",
    sessionCount: 1,
    categoryId: null,
    listingKind: "appointment",
    intake: [],
    meetingKind: "meet",
    repeatKind: null,
    repeatCount: 1,
  },
  {
    id: "week",
    name: "Weekly set",
    detail: "1 hour",
    durationMin: 60,
    price: 12000,
    depositPercent: 30,
    depositShortLeadPercent: null,
    shortLeadDays: null,
    depositReturningPercent: null,
    depositPeakPercent: null,
    note: "Same time each week",
    location: "",
    sessionCount: 1,
    categoryId: null,
    listingKind: "appointment",
    intake: [],
    meetingKind: null,
    repeatKind: "weekly",
    repeatCount: 4,
  },
  {
    id: "film",
    name: "House visit",
    detail: "4 hours",
    durationMin: 240,
    price: 25000,
    depositPercent: 40,
    depositShortLeadPercent: null,
    shortLeadDays: null,
    depositReturningPercent: null,
    depositPeakPercent: null,
    note: "On-site work with a held date",
    location: "Your address",
    sessionCount: 1,
    categoryId: null,
    listingKind: "service",
    intake: [
      {
        id: "addr",
        label: "Your address",
        type: "textarea",
        required: true,
        options: [],
      },
    ],
    meetingKind: null,
    repeatKind: null,
    repeatCount: 1,
  },
];

export const DEMO_HOURS = [
  { weekday: 6, startMin: 8 * 60, endMin: 18 * 60 },
  { weekday: 0, startMin: 8 * 60, endMin: 18 * 60 },
] as const;

export { DEMO_TIMEZONE };

export function demoVendorPage(): VendorPage {
  return {
    slug: DEMO_SLUG,
    name: DEMO_NAME,
    blurb:
      "Weekend tutoring in Lagos. Pick a slot. Pay a deposit. The date is yours.",
    photo: null,
    packages: DEMO_PACKAGES,
    categories: [],
    days: upcomingOpenDays([6, 0], 14, new Date(), DEMO_TIMEZONE),
    timezone: DEMO_TIMEZONE,
    currency: "NGN",
    country: "NG",
    whatsapp: null,
    isDemo: true,
    paymentsOn: false,
    bankReady: false,
    planLive: true,
    growth: true,
    showHeldMark: true,
    storefront: {
      heroLine: "Math and English for WAEC",
      about:
        "Saturday and Sunday mornings in Lagos. Small groups. The deposit holds the seat.",
      expectBody:
        "Bring the syllabus page you are stuck on. Sessions run on time. The deposit holds your seat.",
      cancelPolicy:
        "Move or cancel at least 24 hours ahead from your booking link. Late cancels and no-shows keep the deposit.",
      quotes: [
        {
          quote: "She showed up ready. My daughter stopped skipping Saturday.",
          attribution: "Funke",
          detail: "WAEC English",
        },
        {
          quote: "The slot is the slot. I stopped chasing him on WhatsApp.",
          attribution: "Tunde",
          detail: "Parent",
        },
      ],
      faqs: [
        {
          q: "Where do you teach?",
          a: "A quiet room in Ikeja. The address is on the booking mail.",
        },
        {
          q: "Can I move the day?",
          a: "Yes, from the link in your mail, while the slot is still confirmed.",
        },
      ],
      portfolio: [],
      visitReviews: [
        {
          rating: 5,
          body: "Clear teaching. The deposit meant the seat was actually ours.",
          attribution: "Amara",
        },
        {
          rating: 5,
          body: "On time every Saturday. My son finally opened his books.",
          attribution: "Ibrahim",
        },
      ],
    },
    rating: { average: 5, count: 2 },
  };
}

async function fetchVendorPage(slug: string): Promise<VendorPage | null> {
  const isDemoSlug = slug === DEMO_SLUG;

  if (!isSupabaseConfigured()) {
    return isDemoSlug ? demoVendorPage() : null;
  }

  // Cookie-free so storefront data can be cached across requests.
  const supabase = createPublicSupabase();
  const profileSelects = [
    "id, display_name, slug, timezone, country, currency, bio, logo_url, whatsapp, plan_expires_at, plan_status, plan_tier, hero_line, about_body, cancel_policy, expect_body, booking_window_days",
    "id, display_name, slug, timezone, country, currency, bio, logo_url, plan_expires_at, plan_status, plan_tier, hero_line, about_body, cancel_policy, expect_body, booking_window_days",
    "id, display_name, slug, timezone, country, currency, bio, logo_url, plan_expires_at, plan_status, plan_tier, hero_line, about_body, cancel_policy, expect_body",
    "id, display_name, slug, timezone, country, currency, bio, logo_url, plan_expires_at, plan_status, plan_tier, hero_line, about_body, booking_window_days",
    "id, display_name, slug, timezone, country, currency, bio, logo_url, plan_expires_at, plan_status, plan_tier, hero_line, about_body",
    "id, display_name, slug, timezone, country, currency, bio, logo_url, plan_expires_at, hero_line, about_body",
    "id, display_name, slug, timezone, country, currency, bio, logo_url, plan_expires_at",
    "id, display_name, slug, timezone, country, currency, bio, logo_url",
  ];
  let profile: Record<string, unknown> | null = null;
  for (const select of profileSelects) {
    const result = await supabase.from("profiles").select(select).eq("slug", slug).maybeSingle();
    if (result.error || !result.data) continue;
    const row = result.data as unknown as Record<string, unknown>;
    if (!row.slug) continue;
    profile = row;
    break;
  }

  if (!profile?.slug) {
    return isDemoSlug ? demoVendorPage() : null;
  }

  const selects = [
    "id, name, duration_min, price_cents, deposit_percent, deposit_short_lead_percent, short_lead_days, deposit_returning_percent, deposit_peak_percent, note, location, session_count, category_id, listing_kind, intake_fields, meeting_kind, repeat_kind, repeat_count",
    "id, name, duration_min, price_cents, deposit_percent, deposit_short_lead_percent, short_lead_days, deposit_returning_percent, deposit_peak_percent, note, location, session_count, category_id, intake_fields, meeting_kind, repeat_kind, repeat_count",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count, category_id, intake_fields, meeting_kind, repeat_kind, repeat_count",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count, category_id, intake_fields, meeting_kind",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count, category_id, intake_fields",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count, category_id",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count",
    "id, name, duration_min, price_cents, deposit_percent, note, location",
    "id, name, duration_min, price_cents, deposit_percent, note",
  ];
  let serviceRows: Array<Record<string, unknown>> = [];
  for (const select of selects) {
    const result = await supabase
      .from("services")
      .select(select)
      .eq("vendor_id", profile.id)
      .eq("active", true)
      .order("created_at", { ascending: true });
    if (!result.error) {
      serviceRows = (result.data ?? []) as unknown as Array<Record<string, unknown>>;
      break;
    }
  }

  const [{ data: hours }, categoryResult, quoteResult, faqResult] =
    await Promise.all([
      supabase.from("availability").select("weekday").eq("vendor_id", profile.id),
      supabase
        .from("service_categories")
        .select("id, name, icon, sort_order")
        .eq("vendor_id", profile.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("page_testimonials")
        .select("quote, attribution, detail")
        .eq("vendor_id", profile.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("page_faqs")
        .select("question, answer")
        .eq("vendor_id", profile.id)
        .order("sort_order", { ascending: true }),
    ]);

  // New tables may not exist until migration 029 — never fail the page for them.
  const [portfolioSettled, visitReviewSettled, ratingSettled] = await Promise.allSettled([
    supabase
      .from("page_portfolio")
      .select("id, image_url, caption, sort_order")
      .eq("vendor_id", profile.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("visit_reviews")
      .select("rating, body, display_name")
      .eq("vendor_id", profile.id)
      .eq("publish", true)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("visit_reviews")
      .select("rating")
      .eq("vendor_id", profile.id)
      .eq("publish", true),
  ]);
  const portfolioResult =
    portfolioSettled.status === "fulfilled"
      ? portfolioSettled.value
      : { data: null, error: { message: "unavailable" } };
  const visitReviewResult =
    visitReviewSettled.status === "fulfilled"
      ? visitReviewSettled.value
      : { data: null, error: { message: "unavailable" } };
  const ratingResult =
    ratingSettled.status === "fulfilled"
      ? ratingSettled.value
      : { data: null, error: { message: "unavailable" } };

  const categories: VendorPageCategory[] = (categoryResult.data ?? []).map(
    (row) => ({
      id: row.id as string,
      name: row.name as string,
      icon: (row.icon as string) || "",
    }),
  );

  const packages: VendorPagePackage[] = serviceRows.map((row) => ({
    id: row.id as string,
    name: row.name as string,
    detail: formatDuration(row.duration_min as number),
    durationMin: row.duration_min as number,
    price: (row.price_cents as number) / 100,
    depositPercent: row.deposit_percent as number,
    depositShortLeadPercent:
      row.deposit_short_lead_percent == null
        ? null
        : Number(row.deposit_short_lead_percent) || null,
    shortLeadDays:
      row.short_lead_days == null ? null : Number(row.short_lead_days) || null,
    depositReturningPercent:
      row.deposit_returning_percent == null
        ? null
        : Number(row.deposit_returning_percent) || null,
    depositPeakPercent:
      row.deposit_peak_percent == null
        ? null
        : Number(row.deposit_peak_percent) || null,
    note: (row.note as string) || "",
    location: (row.location as string) || "",
    sessionCount: Math.max(
      1,
      Number((row.session_count as number | null | undefined) ?? 1) || 1,
    ),
    categoryId: (row.category_id as string | null | undefined) ?? null,
    listingKind: parseListingKind(row.listing_kind),
    intake: parseIntakeFields(row.intake_fields),
    meetingKind: parseMeetingKind(row.meeting_kind),
    repeatKind: parseRepeatKind(row.repeat_kind),
    repeatCount: (() => {
      const count = parseRepeatCount(row.repeat_count);
      const kind = parseRepeatKind(row.repeat_kind);
      return isRepeating(kind, count) ? count : 1;
    })(),
  }));

  const weekdays = [
    ...new Set((hours ?? []).map((row) => row.weekday as number)),
  ];
  const timezone = (profile.timezone as string) || "Africa/Lagos";
  const bookingWindowDays = Math.min(
    90,
    Math.max(7, Number((profile as { booking_window_days?: number }).booking_window_days ?? 14) || 14),
  );
  const country = ((profile.country as string) || "NG").toUpperCase();
  const currency = (profile.currency as string) || "NGN";
  const expiresAt = (profile as { plan_expires_at?: string | null }).plan_expires_at;
  const planProfile = {
    plan_status: (profile as { plan_status?: string | null }).plan_status,
    plan_expires_at: expiresAt,
    plan_tier: (profile as { plan_tier?: string | null }).plan_tier,
  };
  // Free (and expired Pro → Free) always take deposits. Live Pro also does.
  const planLive =
    !("plan_expires_at" in (profile as object)) ||
    effectivePlanTier(planProfile) === "free" ||
    planIsLive(expiresAt);
  const growth = planHasGrowth(planProfile);

  let bankReady = false;
  if (PAYSTACK_COUNTRIES.has(country) && isServiceRoleConfigured()) {
    try {
      const admin = createAdminSupabase();
      const { data: payout } = await admin
        .from("payout_accounts")
        .select("paystack_subaccount")
        .eq("vendor_id", profile.id)
        .maybeSingle();
      bankReady = Boolean(payout?.paystack_subaccount);
    } catch {
      bankReady = false;
    }
  }

  return {
    slug: profile.slug as string,
    name: profile.display_name as string,
    blurb:
      ((profile.bio as string) || "").trim() || "Pay a deposit. Keep the slot.",
    photo: ((profile as { logo_url?: string | null }).logo_url as string) || null,
    packages,
    categories,
    days: upcomingOpenDays(weekdays, bookingWindowDays, new Date(), timezone),
    timezone,
    currency,
    country,
    whatsapp: ((profile.whatsapp as string) || "").trim() || null,
    isDemo: false,
    paymentsOn:
      isServiceRoleConfigured() && paymentsReady(country) && bankReady && planLive,
    bankReady,
    planLive,
    growth,
    showHeldMark: !growth,
    storefront: normalizeStorefront({
      heroLine: ((profile.hero_line as string) || "").trim(),
      about: ((profile.about_body as string) || "").trim(),
      expectBody: ((profile.expect_body as string) || "").trim(),
      cancelPolicy: ((profile.cancel_policy as string) || "").trim(),
      quotes: (quoteResult.data ?? []).map((row) => ({
        quote: (row.quote as string) || "",
        attribution: (row.attribution as string) || "",
        detail: (row.detail as string) || "",
      })),
      faqs: (faqResult.data ?? []).map((row) => ({
        q: (row.question as string) || "",
        a: (row.answer as string) || "",
      })),
      portfolio: (portfolioResult.error ? [] : portfolioResult.data ?? [])
        .map((row) => ({
          id: row.id as string,
          imageUrl: (row.image_url as string) || "",
          caption: (row.caption as string) || "",
        }))
        .filter((item) => item.imageUrl),
      visitReviews: (visitReviewResult.error ? [] : visitReviewResult.data ?? [])
        .map((row) => ({
          rating: Number(row.rating) || 5,
          body: (row.body as string) || "",
          attribution: (row.display_name as string) || "Client",
        }))
        .filter((item) => item.body),
    }),
    rating: summarizeVisitRatings(ratingResult.error ? [] : ratingResult.data ?? []),
  };
}

/** Request-deduped + 60s cross-request cache for public storefronts. */
export const loadVendorPage = cache(async (slug: string): Promise<VendorPage | null> => {
  return unstable_cache(() => fetchVendorPage(slug), ["vendor-page-v4", slug], {
    revalidate: 60,
  })();
});
