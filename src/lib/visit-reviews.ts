import { createAdminSupabase } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";

export const VISIT_REVIEW_BODY_MIN = 8;
export const VISIT_REVIEW_BODY_MAX = 600;
export const VISIT_REVIEW_NAME_MAX = 80;

export type VisitRatingSummary = {
  average: number;
  count: number;
};

/** Standard storefront format: 4.9 from 24 reviews */
export function formatVisitRating(summary: VisitRatingSummary | null | undefined) {
  if (!summary || summary.count < 1) return null;
  const avg = Math.round(summary.average * 10) / 10;
  const label = avg % 1 === 0 ? avg.toFixed(0) : avg.toFixed(1);
  const noun = summary.count === 1 ? "review" : "reviews";
  return {
    averageLabel: label,
    count: summary.count,
    line: `${label} from ${summary.count} ${noun}`,
    compact: `${label} (${summary.count})`,
  };
}

export function summarizeVisitRatings(
  rows: Array<{ rating: number } | null | undefined>,
): VisitRatingSummary | null {
  const ratings = rows
    .map((row) => Number(row?.rating))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
  if (ratings.length === 0) return null;
  const sum = ratings.reduce((a, b) => a + b, 0);
  return {
    average: sum / ratings.length,
    count: ratings.length,
  };
}

export async function loadVisitRatingSummary(vendorId: string) {
  try {
    const admin = createAdminSupabase();
    const { data, error } = await admin
      .from("visit_reviews")
      .select("rating")
      .eq("vendor_id", vendorId)
      .eq("publish", true);
    if (error || !data) return null;
    return summarizeVisitRatings(data);
  } catch {
    return null;
  }
}

export async function findBookingForReview(token: string, slug: string) {
  const admin = createAdminSupabase();
  const { data: booking } = await admin
    .from("bookings")
    .select(
      "id, vendor_id, status, customer_name, customer_email, manage_token, completed_at, starts_at",
    )
    .eq("manage_token", token)
    .maybeSingle();
  if (!booking) return null;

  const { data: profile } = await admin
    .from("profiles")
    .select("id, slug, display_name")
    .eq("id", booking.vendor_id)
    .maybeSingle();
  if (!profile || profile.slug !== slug) return null;

  const { data: existing } = await admin
    .from("visit_reviews")
    .select("id, rating, body, display_name, publish")
    .eq("booking_id", booking.id)
    .maybeSingle();

  return {
    booking,
    profile: {
      id: profile.id as string,
      slug: profile.slug as string,
      name: (profile.display_name as string) || "Professional",
    },
    existing: existing
      ? {
          id: existing.id as string,
          rating: Number(existing.rating) || 5,
          body: (existing.body as string) || "",
          displayName: (existing.display_name as string) || "",
          publish: Boolean(existing.publish),
        }
      : null,
  };
}

export async function submitVisitReview(input: {
  token: string;
  slug: string;
  rating: number;
  body: string;
  displayName: string;
}) {
  const rating = Math.round(Number(input.rating));
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return { error: "Choose a rating from 1 to 5 stars." };
  }
  const body = input.body.trim();
  if (body.length < VISIT_REVIEW_BODY_MIN) {
    return { error: `Write at least ${VISIT_REVIEW_BODY_MIN} characters.` };
  }
  if (body.length > VISIT_REVIEW_BODY_MAX) {
    return { error: `Keep the review under ${VISIT_REVIEW_BODY_MAX} characters.` };
  }
  const displayName = input.displayName.trim().slice(0, VISIT_REVIEW_NAME_MAX);
  if (displayName.length < 1) {
    return { error: "Add the name to show with your review." };
  }

  const found = await findBookingForReview(input.token, input.slug);
  if (!found) return { error: "This review link is not valid." };
  if (found.booking.status !== "completed") {
    return { error: "Reviews open after the visit is marked complete." };
  }
  if (found.existing) {
    return { error: "You already left a review for this visit." };
  }

  const admin = createAdminSupabase();
  const { error } = await admin.from("visit_reviews").insert({
    booking_id: found.booking.id,
    vendor_id: found.profile.id,
    rating,
    body,
    display_name: displayName,
    publish: true,
  });
  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.code === "23505") {
      return { error: "You already left a review for this visit." };
    }
    return { error: "Could not save your review. Try again." };
  }
  revalidatePath(`/book/${input.slug}`);
  return { ok: true as const, studioName: found.profile.name };
}
