"use server";

import { revalidatePath } from "next/cache";
import { submitVisitReview } from "@/lib/visit-reviews";

export async function submitClientVisitReview(formData: FormData) {
  const slug = String(formData.get("slug") ?? "").trim();
  const token = String(formData.get("token") ?? "").trim();
  const rating = Number(formData.get("rating"));
  const body = String(formData.get("body") ?? "");
  const displayName = String(formData.get("displayName") ?? "");
  if (!slug || !token) return { error: "This review link is not valid." };
  const result = await submitVisitReview({ slug, token, rating, body, displayName });
  if ("ok" in result && result.ok) {
    revalidatePath(`/book/${slug}`);
  }
  return result;
}
