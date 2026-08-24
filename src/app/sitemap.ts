import type { MetadataRoute } from "next";
import { DEMO_SLUG } from "@/lib/constants";
import { absUrl } from "@/lib/seo";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export const revalidate = 3600;

const MARKETING: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/pricing", changeFrequency: "weekly", priority: 0.9 },
  { path: "/how-it-works", changeFrequency: "monthly", priority: 0.9 },
  { path: "/about", changeFrequency: "monthly", priority: 0.8 },
  { path: `/book/${DEMO_SLUG}`, changeFrequency: "weekly", priority: 0.8 },
  { path: "/help", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.6 },
  { path: "/security", changeFrequency: "yearly", priority: 0.5 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.4 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.4 },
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

async function publicSlugs() {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) return [];
  const admin = createAdminSupabase();
  const { data, error } = await admin
    .from("profiles")
    .select("slug, updated_at")
    .not("slug", "is", null)
    .limit(4000);
  if (error) return [];
  return (data ?? []).filter(
    (row): row is { slug: string; updated_at: string | null } =>
      typeof row.slug === "string" &&
      SLUG_RE.test(row.slug) &&
      row.slug !== DEMO_SLUG,
  );
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const marketing = marketingEntries(now);
  try {
    const vendors = await withTimeout(publicSlugs(), 2500);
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
}
