import type { Metadata } from "next";
import { PayoutSettings } from "@/components/dashboard/PayoutSettings";
import { dict } from "@/lib/i18n";
import { googleRedirectUri } from "@/lib/google-calendar";
import { getLang } from "@/lib/i18n/server";
import { originFromHeaders } from "@/lib/origin";
import { headers } from "next/headers";
import { isGoogleConfigured, isZoomConfigured } from "@/lib/supabase/config";
import { requireVendor } from "@/lib/supabase/vendor";
import { zoomRedirectUri } from "@/lib/zoom";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [{ user, profile, supabase }, lang, headerList] = await Promise.all([
    requireVendor(),
    getLang(),
    headers(),
  ]);
  const t = dict(lang);
  const origin = originFromHeaders(headerList);
  const googleOn = Boolean(profile.google_refresh_token);
  const zoomOn = Boolean(profile.zoom_refresh_token);
  const appleOn = Boolean(profile.apple_caldav_url);

  const empty = { data: null as { google_event_id?: string | null; apple_event_href?: string | null } | null, error: null as { message?: string } | null };
  const [googleLast, appleLast] = await Promise.all([
    googleOn
      ? supabase
          .from("bookings")
          .select("google_event_id")
          .eq("vendor_id", user.id)
          .eq("status", "confirmed")
          .order("starts_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve(empty),
    appleOn
      ? supabase
          .from("bookings")
          .select("apple_event_href")
          .eq("vendor_id", user.id)
          .eq("status", "confirmed")
          .order("starts_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve(empty),
  ]);

  const googleSyncNote = !googleOn
    ? null
    : !googleLast.data
      ? t.dash.googleWait
      : googleLast.data.google_event_id
        ? t.dash.googleWrote
        : t.dash.googleMiss;
  const appleSyncNote = !appleOn
    ? null
    : appleLast.error
      ? t.dash.appleWait
      : !appleLast.data
        ? t.dash.appleWait
        : appleLast.data.apple_event_href
          ? t.dash.appleWrote
          : t.dash.appleMiss;

  return (
    <PayoutSettings
      email={user.email ?? ""}
      displayName={profile.display_name || ""}
      slug={profile.slug || ""}
      country={profile.country || "NG"}
      currency={profile.currency || "NGN"}
      bio={profile.bio || ""}
      whatsapp={profile.whatsapp || ""}
      bankCode={profile.bank_code || ""}
      accountNumber={profile.account_number || ""}
      accountName={profile.account_name || ""}
      connected={Boolean(profile.paystack_subaccount)}
      photo={profile.logo_url || ""}
      googleOn={googleOn}
      googleReady={isGoogleConfigured()}
      googleTitle={t.dash.google}
      googleOnCopy={t.dash.googleOn}
      googleOffCopy={t.dash.googleOff}
      googleRedirectUri={googleRedirectUri(origin)}
      appUrl={origin}
      connectGoogle={t.dash.connectGoogle}
      googleSyncNote={googleSyncNote}
      zoomOn={zoomOn}
      zoomReady={isZoomConfigured()}
      zoomTitle={t.dash.zoom}
      zoomOnCopy={t.dash.zoomOn}
      zoomOffCopy={t.dash.zoomOff}
      connectZoom={t.dash.connectZoom}
      zoomRedirectUri={zoomRedirectUri(origin)}
      appleOn={appleOn}
      appleTitle={t.dash.apple}
      appleOnCopy={t.dash.appleOn}
      appleOffCopy={t.dash.appleOff}
      connectAppleLabel={t.dash.connectApple}
      appleHintCopy={t.dash.appleHint}
      appleIdLabel={t.dash.appleId}
      applePassLabel={t.dash.applePass}
      appleSyncNote={appleSyncNote}
      passwordCopy={t.auth}
    />
  );
}
