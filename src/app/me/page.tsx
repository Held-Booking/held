import type { Metadata } from "next";
import { PortalLogin } from "@/components/portal/PortalLogin";
import { PortalSurface } from "@/components/portal/PortalSurface";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { loadPortalBookings, loadPortalPacks, portalEmailFromCookie } from "@/lib/portal";
import { nowMs } from "@/lib/now";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { title: "Your bookings", robots: NOINDEX };
export const dynamic = "force-dynamic";

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string; invalid?: string }>;
}) {
  const lang = await getLang();
  const t = dict(lang);
  const query = await searchParams;
  const email = await portalEmailFromCookie();

  if (!email) {
    const note = query.expired
      ? t.portal.expired
      : query.invalid
        ? t.portal.invalid
        : null;
    return <PortalLogin lang={lang} copy={t.portal} note={note} />;
  }

  const bookings = await loadPortalBookings(email);
  const packs = await loadPortalPacks(email);
  return (
    <PortalSurface
      lang={lang}
      copy={t.portal}
      bookings={bookings}
      packs={packs}
      nowMs={nowMs()}
    />
  );
}
