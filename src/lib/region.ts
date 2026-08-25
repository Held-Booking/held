import { COUNTRIES, countryMeta } from "@/lib/gateways";

const TIMEZONE_COUNTRY: Record<string, string> = {
  "Africa/Lagos": "NG",
  "Africa/Accra": "GH",
  "Africa/Nairobi": "KE",
  "Africa/Johannesburg": "ZA",
  "Africa/Abidjan": "CI",
};

export function detectCountry(input: {
  formCountry?: string | null;
  headerCountry?: string | null;
  timezone?: string | null;
}) {
  const form = (input.formCountry ?? "").toUpperCase();
  if (COUNTRIES.some((item) => item.id === form)) return countryMeta(form);

  const header = (input.headerCountry ?? "").toUpperCase();
  if (COUNTRIES.some((item) => item.id === header)) return countryMeta(header);

  const zone = input.timezone ?? "";
  const fromZone = TIMEZONE_COUNTRY[zone];
  if (fromZone) return countryMeta(fromZone);

  return countryMeta("NG");
}

export function starterPriceCents(currency: string) {
  switch (currency) {
    case "NGN":
      return 1_500_000;
    case "GHS":
      return 80_000;
    case "KES":
      return 800_000;
    case "ZAR":
      return 80_000;
    case "XOF":
      return 5_000_000;
    default:
      return 1_500_000;
  }
}
