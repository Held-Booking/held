export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

const CURRENCY_SYMBOL: Record<string, string> = {
  USD: "$",
  NGN: "₦",
  GHS: "GH₵",
  KES: "KSh",
  ZAR: "R",
  XOF: "CFA ",
  GBP: "£",
  CAD: "CA$",
  EUR: "€",
  AUD: "A$",
  NZD: "NZ$",
  AED: "AED ",
  SAR: "SAR ",
  INR: "₹",
};

function groupInt(value: string) {
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatMoney(amount: number, currency = "USD") {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const whole = abs % 1 === 0;
  const raw = whole ? String(Math.round(abs)) : abs.toFixed(2);
  const [int, frac] = raw.split(".");
  const body = frac ? `${groupInt(int)}.${frac}` : groupInt(int);
  const symbol = CURRENCY_SYMBOL[currency] ?? `${currency} `;
  return `${sign}${symbol}${body}`;
}
