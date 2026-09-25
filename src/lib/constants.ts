export const BRAND = {
  name: "Held",
  tagline: "Hold the date.",
  description:
    "Booking software for professionals. Clients choose a service, pick a time, and pay a deposit so the date is actually booked. Free is $0/month with a 5% Held fee on successful payments. Pro is $12/month or $99/year with a 0% Held fee. Payment processor fees are separate.",
} as const;

export const BRAND_ALIASES = [
  "Held Software Limited",
  "BookHeld",
  "bookheld",
  "bookheld.app",
  "Held booking",
] as const;

export const PRICE = {
  /** Pro subscription (USD). Free is $0 with a platform fee — see HELD_PLATFORM_FEE_PERCENT. */
  proMonthly: 12,
  proYearly: 99,
  /** @deprecated Use proMonthly */
  monthly: 12,
  /** @deprecated Use proYearly */
  yearly: 99,
  /** @deprecated Growth removed — mapped to Pro */
  growthMonthly: 12,
  /** @deprecated Growth removed — mapped to Pro */
  growthYearly: 99,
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

/** Held’s public profiles. Empty hrefs stay off the site until the account exists. */
export const SOCIAL = {
  linkedin: "https://www.linkedin.com/company/held-software-limited",
  instagram: "https://www.instagram.com/held.bookings/",
  x: "",
  youtube: "",
} as const;

export const SOCIAL_PROFILES = [
  { id: "linkedin" as const, href: SOCIAL.linkedin, label: "LinkedIn" },
  { id: "instagram" as const, href: SOCIAL.instagram, label: "Instagram" },
  { id: "x" as const, href: SOCIAL.x, label: "X" },
  { id: "youtube" as const, href: SOCIAL.youtube, label: "YouTube" },
] as const;

export type SocialId = (typeof SOCIAL_PROFILES)[number]["id"];

export function visibleSocials() {
  return SOCIAL_PROFILES.filter((item) => item.href);
}
