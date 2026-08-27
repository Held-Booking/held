import type { Metadata } from "next";
import { PayoutSettings } from "@/components/dashboard/PayoutSettings";
import { dict } from "@/lib/i18n";
import { googleRedirectUri } from "@/lib/google-calendar";
import { getLang } from "@/lib/i18n/server";
import { originFromHeaders } from "@/lib/origin";
import { headers } from "next/headers";
import { isGoogleConfigured, isZoomConfigured } from "@/lib/supabase/config";
import { requireVendor } from "@/lib/supabase/vendor";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user, profile, supabase } = await requireVendor();
  const t = dict(await getLang());
  const origin = originFromHeaders(await headers());
  const googleOn = Boolean(profile.google_refresh_token);
  const { data: zoomRow } = await supabase
    .from("profiles")
    .select("zoom_refresh_token")
    .eq("id", user.id)
    .maybeSingle();
  const zoomOn = Boolean(zoomRow?.zoom_refresh_token);
  const { data: appleRow } = await supabase
    .from("profiles")
    .select("apple_caldav_url")
    .eq("id", user.id)
    .maybeSingle();
  const appleOn = Boolean(appleRow?.apple_caldav_url);
  const { data: lastBooking } = googleOn
    ? await supabase
        .from("bookings")
        .select("google_event_id")
        .eq("vendor_id", user.id)
        .eq("status", "confirmed")
        .order("starts_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };
  const googleSyncNote = !googleOn
    ? null
    : !lastBooking
      ? t.dash.googleWait
      : lastBooking.google_event_id
        ? t.dash.googleWrote
        : t.dash.googleMiss;
  let appleSyncNote: string | null = null;
  if (appleOn) {
    const appleLast = await supabase
      .from("bookings")
      .select("apple_event_href")
      .eq("vendor_id", user.id)
      .eq("status", "confirmed")
      .order("starts_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    appleSyncNote = appleLast.error
      ? t.dash.appleWait
      : !appleLast.data
        ? t.dash.appleWait
        : appleLast.data.apple_event_href
          ? t.dash.appleWrote
          : t.dash.appleMiss;
  }
  return (
    <PayoutSettings
      email={user.email ?? ""}
      displayName={(profile.display_name as string) || ""}
      slug={(profile.slug as string) || ""}
      country={(profile.country as string) || "NG"}
      currency={(profile.currency as string) || "NGN"}
      bio={(profile.bio as string) || ""}
      whatsapp={(profile.whatsapp as string) || ""}
      bankCode={(profile.bank_code as string) || ""}
      accountNumber={(profile.account_number as string) || ""}
      accountName={(profile.account_name as string) || ""}
      connected={Boolean(profile.paystack_subaccount)}
      photo={(profile.logo_url as string) || ""}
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
