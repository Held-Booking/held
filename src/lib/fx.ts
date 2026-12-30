/** Paystack charge currencies from their docs. GBP/CAD/EUR display, USD charge. */
export const PAYSTACK_CHARGE_CURRENCIES = new Set([
  "NGN",
  "USD",
  "GHS",
  "ZAR",
  "KES",
]);

const COUNTRY_CURRENCY: Record<string, string> = {
  NG: "NGN",
  GH: "GHS",
  KE: "KES",
  ZA: "ZAR",
  CI: "XOF",
  US: "USD",
  GB: "GBP",
  CA: "CAD",
  AU: "AUD",
  NZ: "NZD",
  IE: "EUR",
  FR: "EUR",
  DE: "EUR",
  ES: "EUR",
  IT: "EUR",
  NL: "EUR",
  BE: "EUR",
  AT: "EUR",
  PT: "EUR",
  FI: "EUR",
  LU: "EUR",
  AE: "AED",
  SA: "SAR",
  IN: "INR",
};

const FX_TTL_MS = 6 * 60 * 60 * 1000;
const fxCache = new Map<string, { at: number; rates: Record<string, number> }>();

export function currencyForCountry(country?: string | null) {
  const code = (country ?? "").trim().toUpperCase();
  if (code.length !== 2) return null;
  return COUNTRY_CURRENCY[code] ?? null;
}

export function clientCountryFromHeaders(headers: {
  get(name: string): string | null;
}) {
  const raw = (
    headers.get("x-vercel-ip-country") ||
    headers.get("cf-ipcountry") ||
    headers.get("x-country-code") ||
    ""
  )
    .trim()
    .toUpperCase();
  if (raw.length === 2 && raw !== "XX" && raw !== "T1") return raw;
  return null;
}

export function clientCountryFromRequest(request: { headers: Headers }) {
  return clientCountryFromHeaders(request.headers);
}

export function chargeCurrencyForClient(input: {
  studioCurrency: string;
  clientCountry?: string | null;
}) {
  const studio = input.studioCurrency.toUpperCase();
  const client = currencyForCountry(input.clientCountry);
  // Prefer a Paystack-chargeable currency. CI/XOF studios must not charge XOF.
  const preferred =
    client && PAYSTACK_CHARGE_CURRENCIES.has(client) ? client : studio;
  if (PAYSTACK_CHARGE_CURRENCIES.has(preferred)) return preferred;
  if (PAYSTACK_CHARGE_CURRENCIES.has("USD")) return "USD";
  if (PAYSTACK_CHARGE_CURRENCIES.has(studio)) return studio;
  return "USD";
}

export function displayCurrencyForClient(input: {
  studioCurrency: string;
  clientCountry?: string | null;
}) {
  const studio = input.studioCurrency.toUpperCase();
  return currencyForCountry(input.clientCountry) ?? studio;
}

export async function fxRates(base: string) {
  const code = base.toUpperCase();
  const cached = fxCache.get(code);
  if (cached && Date.now() - cached.at < FX_TTL_MS) return cached.rates;
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(code)}`, {
      next: { revalidate: 21_600 },
    });
    if (!res.ok) return cached?.rates ?? null;
    const json = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    if (json.result !== "success" || !json.rates) return cached?.rates ?? null;
    fxCache.set(code, { at: Date.now(), rates: json.rates });
    return json.rates;
  } catch {
    return cached?.rates ?? null;
  }
}

/** Convert integer subunits, rounding up so the professional is not shorted. */
export function convertCentsUp(
  amountCents: number,
  from: string,
  to: string,
  rates: Record<string, number> | null,
) {
  const source = from.toUpperCase();
  const target = to.toUpperCase();
  if (source === target) return Math.max(0, Math.round(amountCents));
  const rate = rates?.[target];
  if (!rate || !Number.isFinite(rate) || rate <= 0) return null;
  return Math.max(1, Math.ceil(amountCents * rate));
}

export function convertMajorUp(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number> | null,
) {
  const cents = convertCentsUp(Math.round(amount * 100), from, to, rates);
  if (cents == null) return null;
  return cents / 100;
}

export type ClientQuote = {
  studio: string;
  display: string;
  charge: string;
  rates: Record<string, number> | null;
};

export function moneyLabel(
  amount: number,
  quote: ClientQuote | null | undefined,
  format: (amount: number, currency: string) => string,
  studioCurrency?: string,
) {
  const studio = (quote?.studio || studioCurrency || "").toUpperCase();
  if (!studio) return format(amount, "USD");
  if (!quote || quote.display === studio || !quote.rates) {
    return format(amount, studio);
  }
  const converted = convertMajorUp(amount, studio, quote.display, quote.rates);
  if (converted == null) return format(amount, studio);
  return format(converted, quote.display);
}

export async function quoteForStudio(input: {
  studioCurrency: string;
  clientCountry?: string | null;
}): Promise<ClientQuote> {
  const studio = input.studioCurrency.toUpperCase();
  const display = displayCurrencyForClient({
    studioCurrency: studio,
    clientCountry: input.clientCountry,
  });
  const charge = chargeCurrencyForClient({
    studioCurrency: studio,
    clientCountry: input.clientCountry,
  });
  const rates =
    display !== studio || charge !== studio ? await fxRates(studio) : null;
  return { studio, display, charge, rates };
}

export async function quoteClientCharge(input: {
  studioCents: number;
  studioCurrency: string;
  clientCountry?: string | null;
}) {
  const studio = input.studioCurrency.toUpperCase();
  const display = displayCurrencyForClient(input);
  const charge = chargeCurrencyForClient(input);
  if (charge === studio && display === studio) {
    return {
      studio,
      display,
      charge,
      chargeCents: Math.max(0, Math.round(input.studioCents)),
      rates: null as Record<string, number> | null,
    };
  }
  const rates = await fxRates(studio);
  const chargeCents =
    convertCentsUp(input.studioCents, studio, charge, rates) ??
    Math.max(0, Math.round(input.studioCents));
  return {
    studio,
    display,
    charge: rates ? charge : studio,
    chargeCents: rates ? chargeCents : Math.max(0, Math.round(input.studioCents)),
    rates,
  };
}
