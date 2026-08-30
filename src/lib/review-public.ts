export type PublishedReview = {
  id: string;
  body: string;
  displayName: string;
  trade: string;
  city: string;
  rating: number;
  photo: string | null;
};

/** Ilorin is the company seat only. Reviews and marketing never name it. */
export function publicCity(city: string) {
  const value = city.trim();
  if (!value) return "";
  if (/\b(ilorin|kwara|إلورين|伊洛林)\b/i.test(value)) return "";
  return value;
}
