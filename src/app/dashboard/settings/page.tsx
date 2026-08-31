import type { Metadata } from "next";
import { BlockEditor } from "@/components/dashboard/BlockEditor";
import { HoursEditor } from "@/components/dashboard/HoursEditor";
import { ReviewAsk } from "@/components/dashboard/ReviewAsk";
import { PayoutSettings } from "@/components/dashboard/PayoutSettings";
import { SettingsHub } from "@/components/dashboard/SettingsHub";
import { dict } from "@/lib/i18n";
import { googleRedirectUri } from "@/lib/google-calendar";
import { getLang } from "@/lib/i18n/server";
import { originFromHeaders } from "@/lib/origin";
import { headers } from "next/headers";
import { isGoogleConfigured, isServiceRoleConfigured, isZoomConfigured } from "@/lib/supabase/config";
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
  let googleLive: boolean | null = googleOn ? null : false;
  if (googleOn && profile.google_refresh_token) {
    try {
      const { probeGoogleCalendar } = await import("@/lib/google-calendar");
      await probeGoogleCalendar(profile.google_refresh_token);
      googleLive = true;
    } catch (err) {
      googleLive = false;
      const message = err instanceof Error ? err.message : "";
      const { isDeadGoogleAuth } = await import("@/lib/google-calendar");
      if (isDeadGoogleAuth(message) && isServiceRoleConfigured()) {
        try {
          const { createAdminSupabase } = await import("@/lib/supabase/admin");
          await createAdminSupabase()
            .from("profiles")
            .update({
              google_refresh_token: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", user.id);
        } catch {
          // Settings still opens.
        }
      }
    }
  }
  const zoomOn = Boolean(profile.zoom_refresh_token);

  const empty = { data: null as { google_event_id?: string | null } | null, error: null as { message?: string } | null };
  const [googleLast, hours, blocks, reviewRow] = await Promise.all([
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
    supabase
      .from("held_reviews")
      .select("body, display_name, trade, city, rating, publish")
      .eq("vendor_id", user.id)
      .maybeSingle(),
  ]);

  let lastGoogle = googleLast;
  if (googleOn && googleLive !== false && isServiceRoleConfigured()) {
    try {
      const { createAdminSupabase } = await import("@/lib/supabase/admin");
      const { backfillUpcomingGoogle } = await import("@/lib/meeting");
      await backfillUpcomingGoogle(createAdminSupabase(), user.id);
      const again = await supabase
        .from("bookings")
        .select("google_event_id")
        .eq("vendor_id", user.id)
        .eq("status", "confirmed")
        .order("starts_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!again.error) lastGoogle = again;
    } catch {
      // Settings still opens if Google write fails.
    }
  }

  const googleSyncNote =
    googleLive === false
      ? t.dash.googleDead
      : !googleOn
        ? null
        : !lastGoogle.data
          ? t.dash.googleWait
          : lastGoogle.data.google_event_id
            ? t.dash.googleWrote
            : t.dash.googleMiss;

  let googleEventUrl: string | null = null;
  if (
    googleOn &&
    googleLive !== false &&
    profile.google_refresh_token
  ) {
    try {
      const { getHeldCalendarEventLink } = await import("@/lib/google-calendar");
      googleEventUrl = await getHeldCalendarEventLink({
        refreshToken: profile.google_refresh_token,
        calendarId: profile.google_calendar_id,
        eventId: lastGoogle.data?.google_event_id as string | null | undefined,
      });
    } catch {
      googleEventUrl = null;
    }
  }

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
    googleOn: googleOn && googleLive !== false,
    googleReady: isGoogleConfigured(),
    googleTitle: t.dash.google,
    googleOnCopy: t.dash.googleOn,
    googleOffCopy: t.dash.googleOff,
    googleRedirectUri: googleRedirectUri(origin),
    appUrl: origin,
    connectGoogle: t.dash.connectGoogle,
    googlePush: t.dash.googlePush,
    googleOpenEvent: t.dash.googleOpenEvent,
    googleEventUrl,
    googleSyncNote,
    zoomOn,
    zoomReady: isZoomConfigured(),
    zoomTitle: t.dash.zoom,
    zoomOnCopy: t.dash.zoomOn,
    zoomOffCopy: t.dash.zoomOff,
    connectZoom: t.dash.connectZoom,
    zoomRedirectUri: zoomRedirectUri(origin),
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
        review: t.dash.review,
        reviewHint: t.dash.reviewHint,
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
      review={
        <ReviewAsk
          displayName={(profile.display_name as string) || ""}
          allowDismiss={false}
          initial={
            reviewRow.data
              ? {
                  body: String(reviewRow.data.body ?? ""),
                  displayName: String(reviewRow.data.display_name ?? ""),
                  trade: String(reviewRow.data.trade ?? ""),
                  city: String(reviewRow.data.city ?? ""),
                  rating: Number(reviewRow.data.rating ?? 5),
                  publish: Boolean(reviewRow.data.publish),
                }
              : null
          }
        />
      }
    />
  );
}
