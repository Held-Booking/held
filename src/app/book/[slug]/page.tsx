import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingSurface } from "@/components/booking/BookingSurface";
import { JsonLd } from "@/components/seo/JsonLd";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { absUrl, breadcrumbNode, pageMeta, professionalServiceNode } from "@/lib/seo";
import { loadVendorPage } from "@/lib/vendor-page";

// Public storefront can refresh periodically; slots still fetch live on the client.
export const revalidate = 60;

function bookDescription(
  name: string,
  isDemo: boolean,
  packages: Array<{ name: string }>,
) {
  if (isDemo) {
    return "See a live Held booking page. Pick a package and a time. This example cannot take a real deposit.";
  }
  const named = packages
    .map((item) => item.name.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (named.length > 0) {
    return `Book ${name} on Held. ${named.join(", ")}. Choose a time and pay a deposit to hold the date.`;
  }
  return `Book ${name} on Held at bookheld.app. Choose a package and a time, then pay a deposit to hold the date.`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await loadVendorPage(slug);
  if (!page) {
    return pageMeta({
      title: "Page not found",
      description: "That Held booking page does not exist.",
      path: `/book/${slug}`,
      index: false,
    });
  }
  const index = page.isDemo || (page.planLive && page.packages.length > 0);
  return pageMeta({
    title: page.isDemo ? `Demo: ${page.name}` : `Book ${page.name}`,
    description: bookDescription(page.name, page.isDemo, page.packages),
    path: `/book/${slug}`,
    index,
  });
}

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pkg?: string; date?: string; start?: string }>;
}) {
  const { slug } = await params;
  const deep = await searchParams;
  const page = await loadVendorPage(slug);
  if (!page) notFound();
  const lang = await getLang();
  const t = dict(lang);
  const description = bookDescription(page.name, page.isDemo, page.packages);
  const initialPkg =
    typeof deep.pkg === "string" && page.packages.some((p) => p.id === deep.pkg)
      ? deep.pkg
      : undefined;
  const initialDate =
    typeof deep.date === "string" && page.days.some((d) => d.id === deep.date)
      ? deep.date
      : undefined;
  return (
    <>
      <JsonLd
        data={breadcrumbNode([
          { name: "Held", path: "/" },
          { name: page.name, path: `/book/${page.slug}` },
        ])}
      />
      <JsonLd
        data={professionalServiceNode({
          name: page.name,
          slug: page.slug,
          description,
          image: page.photo,
          country: page.country,
          currency: page.currency,
          packages: page.packages.map((item) => ({
            name: item.name,
            price: item.price,
          })),
          rating: page.rating,
        })}
      />
      {page.storefront.faqs.length > 0 ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "@id": absUrl(`/book/${page.slug}#faq`),
            mainEntity: page.storefront.faqs.map((item) => ({
              "@type": "Question",
              name: item.q,
              acceptedAnswer: {
                "@type": "Answer",
                text: item.a,
              },
            })),
          }}
        />
      ) : null}
      <BookingSurface
        page={page}
        lang={lang}
        copy={t.book}
        nav={page.isDemo ? t.nav : undefined}
        initialPkg={initialPkg}
        initialDate={initialDate}
      />
    </>
  );
}
