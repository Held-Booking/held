import type { Metadata } from "next";
import { BlockEditor } from "@/components/dashboard/BlockEditor";
import { HoursEditor } from "@/components/dashboard/HoursEditor";
import { PayoutSettings } from "@/components/dashboard/PayoutSettings";
import { SettingsHub } from "@/components/dashboard/SettingsHub";
import { dict } from "@/lib/i18n";
import { googleRedirectUri } from "@/lib/google-calendar";
import { getLang } from "@/lib/i18n/server";
import { originFromHeaders } from "@/lib/origin";
import { headers } from "next/headers";
import { isGoogleConfigured, isZoomConfigured } from "@/lib/supabase/config";
import { requireVendor } from "@/lib/supabase/vendor";
import { getDashTheme } from "@/lib/theme-server";
import { zoomRedirectUri } from "@/lib/zoom";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ panel?: string }>;
}) {
  const [{ user, profile, supabase }, lang, headerList, theme, query] = await Promise.all([
    requireVendor(),
    getLang(),
    headers(),
    getDashTheme(),
    searchParams,
  ]);
  const t = dict(lang);
  const origin = originFromHeaders(headerList);
  const googleOn = Boolean(profile.google_refresh_token);
  const zoomOn = Boolean(profile.zoom_refresh_token);
  const appleOn = Boolean(profile.apple_caldav_url);

  const empty = { data: null as { google_event_id?: string | null; apple_event_href?: string | null } | null, error: null as { message?: string } | null };
  const [googleLast, appleLast, hours, blocks] = await Promise.all([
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
    supabase
      .from("availability")
      .select("weekday, start_min, end_min")
      .eq("vendor_id", user.id),
    supabase
      .from("time_blocks")
      .select("id, starts_at, ends_at, reason")
      .eq("vendor_id", user.id)
      .gte("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true }),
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

  const payout = {
    email: user.email ?? "",
    displayName: profile.display_name || "",
    slug: profile.slug || "",
    country: profile.country || "NG",
    currency: profile.currency || "NGN",
    bio: profile.bio || "",
    whatsapp: profile.whatsapp || "",
    bankCode: profile.bank_code || "",
    accountNumber: profile.account_number || "",
    accountName: profile.account_name || "",
    connected: Boolean(profile.paystack_subaccount),
    photo: profile.logo_url || "",
    googleOn,
    googleReady: isGoogleConfigured(),
    googleTitle: t.dash.google,
    googleOnCopy: t.dash.googleOn,
    googleOffCopy: t.dash.googleOff,
    googleRedirectUri: googleRedirectUri(origin),
    appUrl: origin,
    connectGoogle: t.dash.connectGoogle,
    googleSyncNote,
    zoomOn,
    zoomReady: isZoomConfigured(),
    zoomTitle: t.dash.zoom,
    zoomOnCopy: t.dash.zoomOn,
    zoomOffCopy: t.dash.zoomOff,
    connectZoom: t.dash.connectZoom,
    zoomRedirectUri: zoomRedirectUri(origin),
    appleOn,
    appleTitle: t.dash.apple,
    appleOnCopy: t.dash.appleOn,
    appleOffCopy: t.dash.appleOff,
    connectAppleLabel: t.dash.connectApple,
    appleHintCopy: t.dash.appleHint,
    appleIdLabel: t.dash.appleId,
    applePassLabel: t.dash.applePass,
    appleSyncNote,
    passwordCopy: t.auth,
    hideChrome: true as const,
  };

  const initialHours = (hours.data ?? []).map((row) => ({
    weekday: row.weekday as number,
    startMin: row.start_min as number,
    endMin: row.end_min as number,
  }));

  return (
    <SettingsHub
      lang={lang}
      theme={theme}
      initialPanel={query.panel}
      labels={{
        settings: t.dash.settings,
        settingsHint: t.dash.settingsHint,
        account: t.dash.accountGroup,
        accountHint: t.dash.accountHint,
        hours: t.dash.hours,
        hoursHint: t.dash.hoursHint,
        calendars: t.dash.calendarsGroup,
        calendarsHint: t.dash.calendarsHint,
        bank: t.dash.bank,
        bankHint: t.dash.bankHint,
        login: t.dash.login,
        loginHint: t.dash.loginHint,
        appearance: t.dash.appearance,
        appearanceHint: t.dash.appearanceHint,
        theme: t.dash.theme,
        themeLight: t.dash.themeLight,
        themeDark: t.dash.themeDark,
        themeSystem: t.dash.themeSystem,
        language: t.dash.language,
      }}
      account={<PayoutSettings {...payout} only="profile" />}
      hours={
        <>
          <HoursEditor
            initial={initialHours}
            bufferMin={profile.buffer_min ?? 0}
            leadMin={profile.lead_min ?? 30}
            hideHeader
          />
          <BlockEditor
            compact
            timezone={(profile.timezone as string) || "Africa/Lagos"}
            initial={(blocks.data ?? []).map((row) => ({
              id: row.id as string,
              startsAt: row.starts_at as string,
              endsAt: row.ends_at as string,
              reason: (row.reason as string) || "",
            }))}
          />
        </>
      }
      calendars={<PayoutSettings {...payout} only="calendars" />}
      bank={<PayoutSettings {...payout} only="bank" />}
      login={<PayoutSettings {...payout} only="login" />}
    />
  );
}
