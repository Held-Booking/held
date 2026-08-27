import { cache } from "react";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const PROFILE_FULL =
  "id, display_name, slug, timezone, country, currency, whatsapp, bio, logo_url, buffer_min, lead_min, plan_status, plan_interval, plan_expires_at, plan_tier, paystack_subscription_code, paystack_email_token, google_refresh_token, google_calendar_id";
const PROFILE_BASE =
  "id, display_name, slug, timezone, country, currency, whatsapp";

type ProfileRow = Record<string, unknown> & {
  id?: string;
  slug?: string | null;
};

export const loadVendor = cache(async () => {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { supabase, user: null, profile: null, payout: null, schemaError: null };
  }

  const full = await supabase
    .from("profiles")
    .select(PROFILE_FULL)
    .eq("id", user.id)
    .maybeSingle();

  let profile = (full.error ? null : full.data) as ProfileRow | null;
  let schemaError = full.error?.message ?? null;
  if (!profile) {
    const base = await supabase
      .from("profiles")
      .select(PROFILE_BASE)
      .eq("id", user.id)
      .maybeSingle();
    profile = (base.data ?? null) as ProfileRow | null;
    schemaError = profile ? null : (base.error?.message ?? schemaError);
  }

  const { data: payout } = await supabase
    .from("payout_accounts")
    .select("bank_code, account_number, account_name, paystack_subaccount")
    .eq("vendor_id", user.id)
    .maybeSingle();

  return { supabase, user, profile, payout, schemaError };
});

export async function requireVendor() {
  const { supabase, user, profile, payout } = await loadVendor();
  if (!user) redirect("/login");
  if (!profile?.slug) redirect("/onboarding");

  return {
    supabase,
    user,
    profile: {
      ...profile,
      plan_status: (profile.plan_status as string | undefined) ?? "trialing",
      plan_interval: (profile.plan_interval as string | null | undefined) ?? null,
      plan_expires_at:
        (profile.plan_expires_at as string | null | undefined) ?? null,
      plan_tier: (profile.plan_tier as string | null | undefined) ?? "starter",
      paystack_subscription_code:
        (profile.paystack_subscription_code as string | null | undefined) ??
        null,
      paystack_email_token:
        (profile.paystack_email_token as string | null | undefined) ?? null,
      whatsapp: (profile.whatsapp as string | null | undefined) ?? null,
      bio: (profile.bio as string | null | undefined) ?? null,
      logo_url: (profile.logo_url as string | null | undefined) ?? null,
      buffer_min: Number(profile.buffer_min ?? 0),
      lead_min: Number(profile.lead_min ?? 30),
      google_refresh_token:
        (profile.google_refresh_token as string | null | undefined) ?? null,
      google_calendar_id:
        (profile.google_calendar_id as string | null | undefined) ?? "primary",
      bank_code: payout?.bank_code ?? null,
      account_number: payout?.account_number ?? null,
      account_name: payout?.account_name ?? null,
      paystack_subaccount: payout?.paystack_subaccount ?? null,
    },
  };
}
