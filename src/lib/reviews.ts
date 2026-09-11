import { createServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isMissingSchema } from "@/lib/supabase/errors";
import { absUrl } from "@/lib/seo";
import { publicCity, publicRating, type PublishedReview } from "@/lib/review-public";

export type { PublishedReview } from "@/lib/review-public";
export { publicCity, publicRating, REVIEW_BODY_MAX, REVIEW_BODY_MIN } from "@/lib/review-public";

function publicPhoto(url: unknown) {
  const value = String(url ?? "").trim();
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) return null;
  return value;
}

export async function listPublishedReviews(): Promise<PublishedReview[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("held_reviews")
      .select("id, vendor_id, body, display_name, trade, city, rating")
      .eq("publish", true)
      .order("created_at", { ascending: false })
      .limit(8);
    if (error) return [];

    const vendorIds = [
      ...new Set(
        (data ?? [])
          .map((row) => String(row.vendor_id ?? "").trim())
          .filter(Boolean),
      ),
    ];
    const photos = new Map<string, string>();
    const slugs = new Map<string, string>();
    if (vendorIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, logo_url, slug")
        .in("id", vendorIds);
      for (const profile of profiles ?? []) {
        const id = String(profile.id);
        const url = publicPhoto(profile.logo_url);
        if (url) photos.set(id, url);
        const slug = String(profile.slug ?? "").trim();
        if (/^[a-z0-9][a-z0-9-]{1,47}$/i.test(slug)) slugs.set(id, slug);
      }
    }

    return (data ?? [])
      .map((row) => {
        const vendorId = String(row.vendor_id ?? "");
        const slug = slugs.get(vendorId);
        return {
        id: row.id as string,
        body: String(row.body ?? "").trim(),
        displayName: String(row.display_name ?? "").trim(),
        trade: String(row.trade ?? "").trim(),
        city: publicCity(String(row.city ?? "")),
        rating: publicRating(row.rating),
        photo: photos.get(vendorId) ?? null,
        pageHref: slug ? `/book/${slug}` : null,
      };
      })
      .filter((row) => row.body.length >= 8 && row.displayName.length > 0);
  } catch {
    return [];
  }
}

export function reviewsNode(reviews: PublishedReview[]) {
  if (reviews.length === 0) return null;
  const avg =
    Math.round(
      (reviews.reduce((sum, row) => sum + row.rating, 0) / reviews.length) * 10,
    ) / 10;
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${absUrl()}/#app`,
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: String(avg),
      reviewCount: String(reviews.length),
      bestRating: "5",
      worstRating: "1",
    },
    review: reviews.map((row) => ({
      "@type": "Review",
      reviewBody: row.body,
      reviewRating: {
        "@type": "Rating",
        ratingValue: String(row.rating),
        bestRating: "5",
        worstRating: "1",
      },
      author: {
        "@type": "Person",
        name: row.displayName,
        ...(row.photo ? { image: row.photo } : {}),
      },
    })),
  };
}

export function reviewTableMissing(message?: string | null) {
  const text = (message ?? "").toLowerCase();
  return (
    isMissingSchema(message) ||
    text.includes("held_reviews") ||
    text.includes("review_ask_sent_at") ||
    text.includes("review_prompt_hidden_at")
  );
}

type VendorDb = Awaited<ReturnType<typeof createServerSupabase>>;

/** After a booked time has ended, until they leave a Held review. Dismiss waits for the next ended booking. */
export function decideHeldReviewAsk(opts: {
  hasReview: boolean;
  latestEnded: string | null;
  hiddenAt: string | null;
}): { ask: boolean; at: string | null } {
  if (opts.hasReview) return { ask: false, at: null };
  const latestEnded = String(opts.latestEnded ?? "").trim();
  if (!latestEnded) return { ask: false, at: null };
  const hiddenAt = String(opts.hiddenAt ?? "").trim();
  if (!hiddenAt) return { ask: true, at: latestEnded };
  const endedMs = Date.parse(latestEnded);
  const hiddenMs = Date.parse(hiddenAt);
  if (!Number.isFinite(endedMs) || !Number.isFinite(hiddenMs)) {
    return { ask: latestEnded > hiddenAt, at: latestEnded };
  }
  return { ask: endedMs > hiddenMs, at: latestEnded };
}

export async function shouldAskHeldReview(
  supabase: VendorDb,
  vendorId: string,
): Promise<{ ask: boolean; at: string | null }> {
  const [review, latestEnded, hidden] = await Promise.all([
    supabase
      .from("held_reviews")
      .select("id")
      .eq("vendor_id", vendorId)
      .maybeSingle(),
    latestEndedBookedAt(supabase, vendorId),
    supabase
      .from("profiles")
      .select("review_prompt_hidden_at")
      .eq("id", vendorId)
      .maybeSingle(),
  ]);
  if (reviewTableMissing(review.error?.message)) return { ask: false, at: null };

  const hiddenAt = reviewTableMissing(hidden.error?.message)
    ? null
    : String(hidden.data?.review_prompt_hidden_at ?? "").trim() || null;

  return decideHeldReviewAsk({
    hasReview: Boolean(review.data),
    latestEnded,
    hiddenAt,
  });
}

async function latestEndedBookedAt(supabase: VendorDb, vendorId: string) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("bookings")
    .select("ends_at")
    .eq("vendor_id", vendorId)
    .in("status", ["confirmed", "completed"])
    .not("ends_at", "is", null)
    .lte("ends_at", now)
    .order("ends_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  const value = String(data?.ends_at ?? "").trim();
  return value || null;
}
