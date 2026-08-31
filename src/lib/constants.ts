export const BRAND = {
  name: "Held",
  tagline: "Hold the date.",
  description:
    "Booking software for professionals. Clients choose a service, pick a time, and pay a deposit so the date is actually booked.",
} as const;

export const BRAND_ALIASES = [
  "Held Software Limited",
  "BookHeld",
  "bookheld",
  "bookheld.app",
  "Held booking",
] as const;

export const PRICE = {
  monthly: 12,
  yearly: 99,
  growthMonthly: 29,
  growthYearly: 239,
} as const;

export const DEMO_SLUG = "kade";
export const DEMO_NAME = "Kade";
export const DEMO_TIMEZONE = "Africa/Lagos";

export const CONTACT = {
  email: "hello@bookheld.app",
  whatsapp: "",
  legalName: "Held Software Limited",
  rcNumber: "9797907",
  tin: "2622301984695",
  address: "No. 10 Bolakale Street, Ilorin West, Ilorin, Kwara, Nigeria",
  addressShort: "Ilorin, Kwara Nigeria",
  hours: "Mon to Sat, 9:00 to 18:00 WAT",
  mapsUrl: "https://share.google/YJKKFkQVEiQ4aYy02",
} as const;

export function heldWhatsappNumber() {
  return (process.env.NEXT_PUBLIC_HELD_WHATSAPP ?? CONTACT.whatsapp).trim();
}

/** Held’s public profiles. Empty strings stay off the site. */
export const SOCIAL = {
  linkedin: "https://www.linkedin.com/company/held-software-limited",
  instagram: "",
  youtube: "",
} as const;

export const SOCIAL_PROFILES = [
  { href: SOCIAL.linkedin, label: "LinkedIn" },
  { href: SOCIAL.instagram, label: "Instagram" },
  { href: SOCIAL.youtube, label: "YouTube" },
] as const;
