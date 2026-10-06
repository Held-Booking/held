export type ListingKind = "appointment" | "service";

export function parseListingKind(raw: unknown): ListingKind {
  const value = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (value === "service") return "service";
  return "appointment";
}
