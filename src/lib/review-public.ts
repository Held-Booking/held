export type PublishedReview = {
  id: string;
  body: string;
  displayName: string;
  trade: string;
  city: string;
  rating: number;
  photo: string | null;
  pageHref: string | null;
};

/** Fits the homepage quote card on a phone without clipping. */
export const REVIEW_BODY_MIN = 24;
export const REVIEW_BODY_MAX = 180;

export function reviewBodyMessage(length: number) {
  if (length < REVIEW_BODY_MIN) {
    return `Write at least ${REVIEW_BODY_MIN} characters.`;
  }
  if (length > REVIEW_BODY_MAX) {
    return `Keep it to ${REVIEW_BODY_MAX} characters.`;
  }
  return null;
}

/** Ilorin is the company seat only. Reviews and marketing never name it. */
export function publicCity(city: string) {
  const value = city.trim();
  if (!value) return "";
  if (/\b(ilorin|kwara|إلورين|伊洛林)\b/i.test(value)) return "";
  return value;
}

/** 1–5 as stored. Missing or invalid values read as 5. */
export function publicRating(value: unknown) {
  if (value == null || value === "") return 5;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 1) return 5;
  return Math.min(5, n);
}
