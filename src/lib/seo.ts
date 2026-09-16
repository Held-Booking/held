import type { Metadata } from "next";
import { BRAND, BRAND_ALIASES, CONTACT, PRICE, SOCIAL } from "@/lib/constants";
import { heldFeeCopy } from "@/lib/plan";

export function siteUrl() {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "https://www.bookheld.app";
  try {
    const url = new URL(raw);
    const host = url.hostname;
    if (
      host === "localhost" ||
      host.startsWith("127.") ||
      host.endsWith(".vercel.app")
    ) {
      return "https://www.bookheld.app";
    }
    if (host === "bookheld.app") url.hostname = "www.bookheld.app";
    return url.origin;
  } catch {
    return "https://www.bookheld.app";
  }
}

export function absUrl(path = "/") {
  if (!path || path === "/") return siteUrl();
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Static PNG. Apps that skip routes without a file extension still unfurl this. */
export const SHARE_IMAGE = {
  url: "/og/held-1200x630.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: `${BRAND.name}. ${BRAND.tagline}`,
} as const;

export function shareImage() {
  return {
    url: absUrl(SHARE_IMAGE.url),
    width: SHARE_IMAGE.width,
    height: SHARE_IMAGE.height,
    type: SHARE_IMAGE.type,
    alt: SHARE_IMAGE.alt,
  };
}

export const NOINDEX: Metadata["robots"] = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
    nosnippet: true,
  },
};

export function pageMeta(input: {
  title: string;
  description: string;
  path: string;
  index?: boolean;
  absoluteTitle?: boolean;
}): Metadata {
  const url = absUrl(input.path);
  const index = input.index !== false;
  const fullTitle = input.title;
  return {
    title: input.absoluteTitle ? { absolute: fullTitle } : fullTitle,
    description: input.description,
    alternates: { canonical: url },
    robots: index
      ? { index: true, follow: true, googleBot: { index: true, follow: true } }
      : NOINDEX,
    openGraph: {
      type: "website",
      url,
      siteName: BRAND.name,
      title: fullTitle,
      description: input.description,
      locale: "en_US",
      alternateLocale: [
        "fr_FR",
        "es_ES",
        "pt_PT",
        "de_DE",
        "ar_001",
        "zh_CN",
      ],
      images: [shareImage()],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: input.description,
      images: [shareImage().url],
    },
  };
}

export function safeJsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function organizationNode() {
  const id = `${absUrl()}/#org`;
  const sameAs = [
    process.env.NEXT_PUBLIC_GOOGLE_BUSINESS_URL?.trim() || CONTACT.mapsUrl,
    SOCIAL.linkedin,
    SOCIAL.instagram,
    SOCIAL.x,
    SOCIAL.youtube,
  ].filter((url): url is string => Boolean(url));
  return {
    "@type": "Organization",
    "@id": id,
    name: CONTACT.legalName,
    legalName: CONTACT.legalName,
    alternateName: [BRAND.name, ...BRAND_ALIASES.filter((n) => n !== CONTACT.legalName)],
    url: absUrl(),
    email: CONTACT.email,
    taxID: CONTACT.tin,
    identifier: {
      "@type": "PropertyValue",
      name: "RC",
      value: CONTACT.rcNumber,
    },
    openingHours: "Mo-Sa 09:00-18:00",
    slogan: BRAND.tagline,
    description: BRAND.description,
    brand: { "@type": "Brand", name: BRAND.name, alternateName: [...BRAND_ALIASES] },
    logo: {
      "@type": "ImageObject",
      url: absUrl("/icon-512.png"),
      width: 512,
      height: 512,
    },
    image: absUrl("/icon-512.png"),
    address: {
      "@type": "PostalAddress",
      streetAddress: CONTACT.address,
      addressLocality: "Ilorin",
      addressRegion: "Kwara",
      addressCountry: "NG",
    },
    contactPoint: {
      "@type": "ContactPoint",
      email: CONTACT.email,
      contactType: "customer support",
      areaServed: ["NG", "GH", "KE", "ZA", "CI"],
      availableLanguage: ["English", "French", "Spanish", "Portuguese", "German", "Arabic", "Chinese"],
    },
    knowsAbout: [
      "booking software",
      "booking software Africa",
      "appointment booking page",
      "booking deposit",
      "WhatsApp booking",
      "Paystack booking deposit",
      "Calendly alternative Africa",
      "software as a service",
    ],
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function websiteNode() {
  return {
    "@type": "WebSite",
    "@id": `${absUrl()}/#website`,
    url: absUrl(),
    name: BRAND.name,
    alternateName: [...BRAND_ALIASES],
    description: BRAND.description,
    inLanguage: ["en", "fr", "es", "pt", "de", "ar", "zh"],
    publisher: { "@id": `${absUrl()}/#org` },
  };
}

export function softwareNode() {
  return {
    "@type": "SoftwareApplication",
    "@id": `${absUrl()}/#app`,
    name: BRAND.name,
    alternateName: [...BRAND_ALIASES],
    url: absUrl(),
    image: absUrl(SHARE_IMAGE.url),
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "AppointmentSchedulingApplication",
    operatingSystem: "Web",
    countriesSupported: ["NG", "GH", "KE", "ZA", "CI"],
    description: BRAND.description,
    keywords:
      "Held, Held Software Limited, bookheld, bookheld.app, booking software Africa, booking page with deposit, Paystack booking, WhatsApp booking, Calendly alternative Africa, photographer booking Africa, Nigeria, Ghana, Kenya, South Africa, Côte d’Ivoire",
    featureList: [
      "Public booking page",
      "Deposit at checkout",
      "No commission on the job",
      "Google Calendar busy times",
      "WhatsApp after booking",
    ],
    offers: [
      {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        name: "Start free",
        description: "14 days. Every Growth feature. No credit card.",
        url: absUrl("/pricing"),
        availability: "https://schema.org/InStock",
      },
      {
        "@type": "Offer",
        price: String(PRICE.monthly),
        priceCurrency: "USD",
        name: "Starter monthly",
        url: absUrl("/pricing"),
        availability: "https://schema.org/InStock",
      },
      {
        "@type": "Offer",
        price: String(PRICE.yearly),
        priceCurrency: "USD",
        name: "Starter yearly",
        url: absUrl("/pricing"),
        availability: "https://schema.org/InStock",
      },
      {
        "@type": "Offer",
        price: String(PRICE.growthMonthly),
        priceCurrency: "USD",
        name: "Growth monthly",
        url: absUrl("/pricing"),
        availability: "https://schema.org/InStock",
      },
      {
        "@type": "Offer",
        price: String(PRICE.growthYearly),
        priceCurrency: "USD",
        name: "Growth yearly",
        url: absUrl("/pricing"),
        availability: "https://schema.org/InStock",
      },
    ],
    publisher: { "@id": `${absUrl()}/#org` },
  };
}

export function faqNode(items: Array<{ q: string; a: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${absUrl()}/#faq`,
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };
}

export function breadcrumbNode(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absUrl(item.path),
    })),
  };
}

export function professionalServiceNode(input: {
  name: string;
  slug: string;
  description: string;
  image?: string | null;
  country: string;
  currency: string;
  packages: Array<{ name: string; price: number }>;
}) {
  const url = absUrl(`/book/${input.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    "@id": `${url}#business`,
    name: input.name,
    url,
    description: input.description,
    image: input.image || undefined,
    areaServed: input.country,
    parentOrganization: { "@id": `${absUrl()}/#org` },
    ...(input.packages.length > 0
      ? {
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: "Packages",
            itemListElement: input.packages.slice(0, 20).map((pkg) => ({
              "@type": "Offer",
              itemOffered: {
                "@type": "Service",
                name: pkg.name,
              },
              price: String(pkg.price),
              priceCurrency: input.currency,
            })),
          },
        }
      : {}),
  };
}

export function howToNode() {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: "How to take bookings with a deposit on Held",
    description:
      "Share one booking page. Clients choose a service, pick a time, and pay a deposit so the date is actually booked.",
    step: [
      {
        "@type": "HowToStep",
        position: 1,
        name: "Share your link",
        text: "Send your Held link in WhatsApp, Instagram, email, or anywhere clients find you.",
        url: absUrl("/how-it-works"),
      },
      {
        "@type": "HowToStep",
        position: 2,
        name: "They choose",
        text: "Your client chooses the service, date, and time.",
      },
      {
        "@type": "HowToStep",
        position: 3,
        name: "They pay",
        text: "The deposit confirms the booking. A reply in chat is not a booking.",
      },
      {
        "@type": "HowToStep",
        position: 4,
        name: "You get on with the work",
        text: "The booking lands in your schedule. The client gets confirmation.",
      },
    ],
  };
}

export const HOME_FAQS = [
  {
    q: "Is a chat a booking?",
    a: "No. A reply in chat is not a booking. The date is held when the deposit is paid.",
  },
  {
    q: "Does Held take a percentage of my bookings?",
    a: `No. Your money stays yours. ${heldFeeCopy().full}. That is Held’s fee, billed in USD. The deposit is yours.`,
  },
  {
    q: "What happens after the 14 days?",
    a: "After 14 days, choose Starter or Growth. The dashboard stays open. New deposits pause until a plan is paid.",
  },
  {
    q: "Where can I take deposits?",
    a: "Held is currently available to professionals in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire. Clients can book from anywhere.",
  },
  {
    q: "Can I try it first?",
    a: "Start free for 14 days. Every Growth feature. No credit card required. Open the demo to see a live example. It cannot take a real deposit. Your own page can, after a bank is on file.",
  },
] as const;
