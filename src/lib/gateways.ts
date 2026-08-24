import { isPaystackConfigured } from "@/lib/supabase/config";

export const PAYSTACK_COUNTRIES = new Set(["NG", "GH", "KE", "ZA", "CI"]);

export const COUNTRIES = [
  { id: "NG", label: "Nigeria", currency: "NGN", timezone: "Africa/Lagos" },
  { id: "GH", label: "Ghana", currency: "GHS", timezone: "Africa/Accra" },
  { id: "KE", label: "Kenya", currency: "KES", timezone: "Africa/Nairobi" },
  { id: "ZA", label: "South Africa", currency: "ZAR", timezone: "Africa/Johannesburg" },
  { id: "CI", label: "Côte d’Ivoire", currency: "XOF", timezone: "Africa/Abidjan" },
] as const;

/** Already-saved pages only. Not offered as a new payout country. */
const OTHER_COUNTRIES = [
  { id: "US", label: "United States", currency: "USD", timezone: "America/New_York" },
  { id: "GB", label: "United Kingdom", currency: "GBP", timezone: "Europe/London" },
  { id: "CA", label: "Canada", currency: "CAD", timezone: "America/Toronto" },
] as const;

export const PAYOUT_BANK_COUNTRIES =
  "Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire";

export const NO_PAYOUT_MESSAGE = `Held pays deposits to banks in ${PAYOUT_BANK_COUNTRIES}.`;

export const CURRENCIES = [
  ...new Map(
    [...COUNTRIES, ...OTHER_COUNTRIES].map((item) => [item.currency, item]),
  ).values(),
].map((item) => ({ id: item.currency, label: `${item.currency} · ${item.label}` }));

export function currencyMeta(code: string) {
  const value = code.toUpperCase();
  return (
    COUNTRIES.find((item) => item.currency === value) ??
    OTHER_COUNTRIES.find((item) => item.currency === value) ??
    COUNTRIES[0]
  );
}

export type PaymentProvider = "paystack" | "stripe";

export function countryMeta(country: string) {
  const code = (country || "NG").toUpperCase();
  return (
    COUNTRIES.find((item) => item.id === code) ??
    OTHER_COUNTRIES.find((item) => item.id === code) ??
    COUNTRIES[0]
  );
}

export function isPayoutCountry(country: string) {
  return PAYSTACK_COUNTRIES.has((country || "NG").toUpperCase());
}

export function resolveProvider(country: string): PaymentProvider | null {
  const code = (country || "NG").toUpperCase();
  if (PAYSTACK_COUNTRIES.has(code) && isPaystackConfigured()) return "paystack";
  return null;
}

export function paymentsReady(country: string) {
  return Boolean(resolveProvider(country));
}
