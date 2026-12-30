import type { MetadataRoute } from "next";
import { DEMO_SLUG } from "@/lib/constants";
import { PAYSTACK_COUNTRIES } from "@/lib/gateways";
import { effectivePlanTier, planIsLive } from "@/lib/plan";
import { absUrl } from "@/lib/seo";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export const revalidate = 3600;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MARKETING: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/booking-software-africa", changeFrequency: "weekly", priority: 0.95 },
  { path: "/calendly-alternative-africa", changeFrequency: "weekly", priority: 0.9 },
  { path: "/photographer-booking-africa", changeFrequency: "weekly", priority: 0.85 },
  { path: "/pricing", changeFrequency: "weekly", priority: 0.9 },
  { path: "/how-it-works", changeFrequency: "weekly", priority: 0.9 },
  { path: "/about", changeFrequency: "monthly", priority: 0.8 },
  { path: `/book/${DEMO_SLUG}`, changeFrequency: "weekly", priority: 0.8 },
  { path: "/help", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.5 },
  { path: "/security", changeFrequency: "yearly", priority: 0.5 },
  { path: "/oauth-demo", changeFrequency: "yearly", priority: 0.2 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/llms.txt", changeFrequency: "weekly", priority: 0.4 },
  { path: "/llms-full.txt", changeFrequency: "weekly", priority: 0.3 },
];

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,47}$/i;

function safeDate(value: string | null | undefined, fallback: Date) {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date;
}

function marketingEntries(now: Date): MetadataRoute.Sitemap {
  return MARKETING.map((item) => ({
    url: absUrl(item.path),
    lastModified: now,
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));
}

function withTimeout<T>(promise: Promise<T>, ms: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("sitemap timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

type PublicSlug = {
  slug: string;
  updated_at: string | null;
};

function pageCanTakeDeposits(row: Record<string, unknown>, bankReady: boolean) {
  const country = String(row.country ?? "NG").toUpperCase();
  if (!PAYSTACK_COUNTRIES.has(country) || !bankReady) return false;
  const expiresAt =
    typeof row.plan_expires_at === "string" ? row.plan_expires_at : null;
  const planLive =
    !("plan_expires_at" in row) ||
    effectivePlanTier({
      plan_status: typeof row.plan_status === "string" ? row.plan_status : null,
      plan_expires_at: expiresAt,
      plan_tier: typeof row.plan_tier === "string" ? row.plan_tier : null,
    }) === "free" ||
    planIsLive(expiresAt);
  return planLive;
}

async function publicSlugs(): Promise<PublicSlug[]> {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) return [];
  try {
    const admin = createAdminSupabase();
    const selects = [
      "id, slug, updated_at, country, plan_expires_at, plan_status, plan_tier",
      "id, slug, updated_at, country, plan_expires_at",
      "id, slug, updated_at, country",
      "id, slug, updated_at",
      "id, slug",
    ];
    let profiles: Array<Record<string, unknown>> = [];
    for (const select of selects) {
      const result = await admin
        .from("profiles")
        .select(select)
        .not("slug", "is", null)
        .limit(2000);
      if (result.error || !result.data) continue;
      profiles = result.data as unknown as Array<Record<string, unknown>>;
      break;
    }
    if (profiles.length === 0) return [];

    const ids = profiles
      .map((row) => (typeof row.id === "string" ? row.id : ""))
      .filter(Boolean);
    const [{ data: services }, { data: payouts }] = await Promise.all([
      admin
        .from("services")
        .select("vendor_id")
        .eq("active", true)
        .in("vendor_id", ids)
        .limit(8000),
      admin
        .from("payout_accounts")
        .select("vendor_id, paystack_subaccount")
        .in("vendor_id", ids)
        .limit(2000),
    ]);
    const withPackages = new Set(
      (services ?? [])
        .map((row) => row.vendor_id as string)
        .filter(Boolean),
    );
    const withBank = new Set(
      (payouts ?? [])
        .filter((row) => Boolean(row.paystack_subaccount))
        .map((row) => row.vendor_id as string),
    );

    return profiles.flatMap((row) => {
      const slug = typeof row.slug === "string" ? row.slug : "";
      const id = typeof row.id === "string" ? row.id : "";
      if (!SLUG_RE.test(slug) || slug === DEMO_SLUG || !id) return [];
      if (!withPackages.has(id)) return [];
      if (!pageCanTakeDeposits(row, withBank.has(id))) return [];
      return [
        {
          slug,
          updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
        },
      ];
    });
  } catch (error) {
    console.error("sitemap vendor query failed", error);
  }
  return [];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  try {
    const marketing = marketingEntries(now);
    try {
      const vendors = await withTimeout(publicSlugs(), 1500);
      return [
        ...marketing,
        ...vendors.map((row) => ({
          url: absUrl(`/book/${row.slug}`),
          lastModified: safeDate(row.updated_at, now),
          changeFrequency: "weekly" as const,
          priority: 0.65,
        })),
      ];
    } catch (error) {
      console.error("sitemap vendors skipped", error);
      return marketing;
    }
  } catch (error) {
    // Never 500 the sitemap — Google needs a stable URL list.
    console.error("sitemap failed; returning homepage only", error);
    return [
      {
        url: absUrl("/"),
        lastModified: now,
        changeFrequency: "weekly",
        priority: 1,
      },
    ];
  }
}
