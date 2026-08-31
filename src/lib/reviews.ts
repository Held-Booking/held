import { createServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isMissingSchema } from "@/lib/supabase/errors";
import { absUrl } from "@/lib/seo";
import { publicCity, type PublishedReview } from "@/lib/review-public";

export type { PublishedReview } from "@/lib/review-public";
export { publicCity } from "@/lib/review-public";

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
    if (vendorIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, logo_url")
        .in("id", vendorIds);
      for (const profile of profiles ?? []) {
        const url = publicPhoto(profile.logo_url);
        if (url) photos.set(String(profile.id), url);
      }
    }

    return (data ?? [])
      .map((row) => ({
        id: row.id as string,
        body: String(row.body ?? "").trim(),
        displayName: String(row.display_name ?? "").trim(),
        trade: String(row.trade ?? "").trim(),
        city: publicCity(String(row.city ?? "")),
        rating: Number(row.rating) || 5,
        photo: photos.get(String(row.vendor_id ?? "")) ?? null,
      }))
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

/** After a confirmed booking, until they leave a Held review. Dismiss waits for the next booking. */
export async function shouldAskHeldReview(
  supabase: VendorDb,
  vendorId: string,
): Promise<{ ask: boolean; at: string | null }> {
  const review = await supabase
    .from("held_reviews")
    .select("id")
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (reviewTableMissing(review.error?.message)) return { ask: false, at: null };
  if (review.data) return { ask: false, at: null };

  const latest = await latestConfirmedBookingAt(supabase, vendorId);
  if (!latest) return { ask: false, at: null };

  const hidden = await supabase
    .from("profiles")
    .select("review_prompt_hidden_at")
    .eq("id", vendorId)
    .maybeSingle();
  if (reviewTableMissing(hidden.error?.message)) return { ask: true, at: latest };
  const hiddenAt = String(hidden.data?.review_prompt_hidden_at ?? "").trim();
  if (!hiddenAt) return { ask: true, at: latest };
  return { ask: latest > hiddenAt, at: latest };
}

async function latestConfirmedBookingAt(supabase: VendorDb, vendorId: string) {
  const { data, error } = await supabase
    .from("bookings")
    .select("created_at")
    .eq("vendor_id", vendorId)
    .eq("status", "confirmed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  const value = String(data?.created_at ?? "").trim();
  return value || null;
}
