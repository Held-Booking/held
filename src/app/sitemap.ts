import type { MetadataRoute } from "next";
import { DEMO_SLUG } from "@/lib/constants";
import { planIsLive } from "@/lib/plan";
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
  { path: "/booking-software-nigeria", changeFrequency: "weekly", priority: 0.95 },
  { path: "/calendly-alternative-nigeria", changeFrequency: "weekly", priority: 0.9 },
  { path: "/photographer-booking-nigeria", changeFrequency: "weekly", priority: 0.85 },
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
  plan_expires_at?: string | null;
};

async function publicSlugs(): Promise<PublicSlug[]> {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) return [];
  try {
    const admin = createAdminSupabase();
    const selects = [
      "slug, updated_at, plan_expires_at",
      "slug, updated_at",
      "slug",
    ];
    for (const select of selects) {
      const result = await admin
        .from("profiles")
        .select(select)
        .not("slug", "is", null)
        .limit(2000);
      if (result.error || !result.data) continue;
      const hasExpiry = select.includes("plan_expires_at");
      return (result.data as unknown as Array<Record<string, unknown>>).flatMap(
        (row) => {
          const slug = typeof row.slug === "string" ? row.slug : "";
          if (!SLUG_RE.test(slug) || slug === DEMO_SLUG) return [];
          if (
            hasExpiry &&
            "plan_expires_at" in row &&
            !planIsLive(
              typeof row.plan_expires_at === "string"
                ? row.plan_expires_at
                : null,
            )
          ) {
            return [];
          }
          return [
            {
              slug,
              updated_at:
                typeof row.updated_at === "string" ? row.updated_at : null,
              plan_expires_at:
                typeof row.plan_expires_at === "string"
                  ? row.plan_expires_at
                  : null,
            },
          ];
        },
      );
    }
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
