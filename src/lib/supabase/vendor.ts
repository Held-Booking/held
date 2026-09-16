import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { loadProfileSecrets } from "@/lib/profile-secrets";
import { sessionNeedsMfa } from "@/lib/mfa";
import { createServerSupabase } from "@/lib/supabase/server";
import { parseBookingTerms, type BookingTerms } from "@/lib/terms";

const PROFILE_FULL =
  "id, display_name, slug, timezone, country, currency, whatsapp, bio, logo_url, buffer_min, lead_min, travel_buffer_min, booking_window_days, same_day_booking, booking_terms, plan_status, plan_interval, plan_expires_at, plan_tier, google_calendar_id";
const PROFILE_CORE =
  "id, display_name, slug, timezone, country, currency, whatsapp, bio, logo_url, buffer_min, lead_min, plan_status, plan_interval, plan_expires_at, plan_tier, google_calendar_id";
const PROFILE_BASE =
  "id, display_name, slug, timezone, country, currency, whatsapp";

type Row = Record<string, unknown>;

export type VendorProfile = {
  id: string;
  display_name: string;
  slug: string;
  timezone: string;
  country: string;
  currency: string;
  whatsapp: string | null;
  bio: string | null;
  logo_url: string | null;
  buffer_min: number;
  lead_min: number;
  travel_buffer_min: number;
  booking_window_days: number;
  same_day_booking: boolean;
  booking_terms: BookingTerms;
  plan_status: string;
  plan_interval: string | null;
  plan_expires_at: string | null;
  plan_tier: string;
  paystack_subscription_code: string | null;
  paystack_email_token: string | null;
  google_refresh_token: string | null;
  google_calendar_id: string;
  zoom_refresh_token: string | null;
  bank_code: string | null;
  account_number: string | null;
  account_name: string | null;
  paystack_subaccount: string | null;
};

function text(row: Row, key: string, fallback = "") {
  const value = row[key];
  return typeof value === "string" ? value : fallback;
}

function maybe(row: Row, key: string) {
  const value = row[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export const loadVendor = cache(async () => {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      supabase,
      user: null as User | null,
      profile: null as Row | null,
      payout: null,
      schemaError: null as string | null,
    };
  }

  const full = await supabase
    .from("profiles")
    .select(PROFILE_FULL)
    .eq("id", user.id)
    .maybeSingle();

  let profile = (full.error ? null : full.data) as Row | null;
  let schemaError = full.error?.message ?? null;
  if (!profile) {
    const core = await supabase
      .from("profiles")
      .select(PROFILE_CORE)
      .eq("id", user.id)
      .maybeSingle();
    profile = (core.error ? null : core.data) as Row | null;
    schemaError = core.error?.message ?? schemaError;
  }
  if (!profile) {
    const base = await supabase
      .from("profiles")
      .select(PROFILE_BASE)
      .eq("id", user.id)
      .maybeSingle();
    profile = (base.data ?? null) as Row | null;
    schemaError = profile ? null : (base.error?.message ?? schemaError);
  }

  const { data: payout } = await supabase
    .from("payout_accounts")
    .select("bank_code, account_number, account_name, paystack_subaccount")
    .eq("vendor_id", user.id)
    .maybeSingle();

  return { supabase, user, profile, payout, schemaError };
});

export const requireVendor = cache(async () => {
  const { supabase, user, profile, payout } = await loadVendor();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  const slug = text(profile, "slug");
  if (!slug) redirect("/onboarding");

  // Bind MFA to every vendor page and server action, not only the layout.
  if (await sessionNeedsMfa(supabase)) {
    redirect("/login/verify");
  }

  const secrets = await loadProfileSecrets(user.id, supabase);

  const vendor: VendorProfile = {
    id: text(profile, "id", user.id),
    display_name: text(profile, "display_name"),
    slug,
    timezone: text(profile, "timezone", "Africa/Lagos"),
    country: text(profile, "country", "NG"),
    currency: text(profile, "currency", "NGN"),
    whatsapp: maybe(profile, "whatsapp"),
    bio: maybe(profile, "bio"),
    logo_url: maybe(profile, "logo_url"),
    buffer_min: Number(profile.buffer_min ?? 0),
    lead_min: Number(profile.lead_min ?? 30),
    travel_buffer_min: Number(profile.travel_buffer_min ?? 0),
    booking_window_days: Number(profile.booking_window_days ?? 14) || 14,
    same_day_booking: profile.same_day_booking !== false,
    booking_terms: parseBookingTerms(profile.booking_terms),
    plan_status: text(profile, "plan_status", "trialing") || "trialing",
    plan_interval: maybe(profile, "plan_interval"),
    plan_expires_at: maybe(profile, "plan_expires_at"),
    plan_tier: text(profile, "plan_tier", "starter") || "starter",
    paystack_subscription_code: secrets.paystack_subscription_code,
    paystack_email_token: secrets.paystack_email_token,
    google_refresh_token: secrets.google_refresh_token,
    google_calendar_id: text(profile, "google_calendar_id", "primary") || "primary",
    zoom_refresh_token: secrets.zoom_refresh_token,
    bank_code: payout?.bank_code ?? null,
    account_number: payout?.account_number ?? null,
    account_name: payout?.account_name ?? null,
    paystack_subaccount: payout?.paystack_subaccount ?? null,
  };

  return { supabase, user, profile: vendor };
});
