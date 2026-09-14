"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  adminDeleteTotpFactors,
  clearRecoveryCodes,
  dropUnverifiedFactors,
  generateRecoveryCodes,
  replaceRecoveryCodes,
  requireAal2,
  sessionNeedsMfa,
  takeRecoveryCode,
  verifiedTotpFactor,
} from "@/lib/mfa";
import { disablePaystackSubscription } from "@/lib/paystack";
import { rateLimitAction } from "@/lib/security/action-guard";
import { fingerprint, securityLog } from "@/lib/security/log";
import { dbErrorMessage } from "@/lib/supabase/errors";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireVendor } from "@/lib/supabase/vendor";

type Ok = { error: string | null };
type Codes = { error: string | null; codes?: string[]; qr?: string; secret?: string; factorId?: string };

async function afterAuthPath(supabase: Awaited<ReturnType<typeof createServerSupabase>>) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/login";
  const { data: profile } = await supabase
    .from("profiles")
    .select("slug")
    .eq("id", user.id)
    .maybeSingle();
  return profile?.slug ? "/dashboard" : "/onboarding";
}

export async function mfaStatus(): Promise<{ on: boolean; needsCode: boolean }> {
  const supabase = await createServerSupabase();
  const factor = await verifiedTotpFactor(supabase);
  return {
    on: Boolean(factor),
    needsCode: await sessionNeedsMfa(supabase),
  };
}

export async function startMfaEnroll(): Promise<Codes> {
  const { supabase, user } = await requireVendor();
  if (await verifiedTotpFactor(supabase)) {
    return { error: "The extra lock is already on." };
  }
  await dropUnverifiedFactors(supabase);
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Held",
  });
  if (error || !data?.totp) {
    return {
      error: "Could not start the extra lock. Authenticator login may be off on this Held project.",
    };
  }
  void user;
  return {
    error: null,
    factorId: data.id,
    qr: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

export async function confirmMfaEnroll(formData: FormData): Promise<Codes> {
  const { supabase, user } = await requireVendor();
  const factorId = String(formData.get("factorId") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!factorId || code.length < 6) {
    return { error: "Enter the 6-digit code from your authenticator." };
  }
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  });
  if (challengeError || !challenge) {
    return { error: "Could not check that code. Try again." };
  }
  const { error } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });
  if (error) return { error: "That code is wrong or expired." };

  const codes = generateRecoveryCodes();
  const stored = await replaceRecoveryCodes(user.id, codes);
  revalidatePath("/dashboard/settings");
  return {
    error: null,
    codes: stored ? codes : [],
  };
}

export async function disableMfa(formData: FormData): Promise<Ok> {
  const { supabase, user } = await requireVendor();
  const factor = await verifiedTotpFactor(supabase);
  if (!factor) return { error: "The extra lock is already off." };
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (code.length < 6) {
    return { error: "Enter the 6-digit code from your authenticator." };
  }
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId: factor.id,
  });
  if (challengeError || !challenge) {
    return { error: "Could not check that code. Try again." };
  }
  const { error } = await supabase.auth.mfa.verify({
    factorId: factor.id,
    challengeId: challenge.id,
    code,
  });
  if (error) return { error: "That code is wrong or expired." };
  const { error: off } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
  if (off) return { error: off.message };
  await clearRecoveryCodes(user.id);
  await supabase.auth.refreshSession();
  revalidatePath("/dashboard/settings");
  return { error: null };
}

export async function newRecoveryCodes(formData: FormData): Promise<Codes> {
  const { supabase, user } = await requireVendor();
  const factor = await verifiedTotpFactor(supabase);
  if (!factor) return { error: "Turn the extra lock on first." };
  const stepped = await requireAal2(supabase);
  if (stepped) return stepped;
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (code.length < 6) {
    return { error: "Enter the 6-digit code from your authenticator." };
  }
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId: factor.id,
  });
  if (challengeError || !challenge) {
    return { error: "Could not check that code. Try again." };
  }
  const { error } = await supabase.auth.mfa.verify({
    factorId: factor.id,
    challengeId: challenge.id,
    code,
  });
  if (error) return { error: "That code is wrong or expired." };
  const codes = generateRecoveryCodes();
  const stored = await replaceRecoveryCodes(user.id, codes);
  if (!stored) return { error: "Could not save new recovery codes." };
  return { error: null, codes };
}

export async function verifyMfaLogin(formData: FormData): Promise<Ok> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Log in first." };
  const limited = await rateLimitAction("mfaVerify", user.id);
  if (limited) {
    securityLog(
      "mfa_verify_rate_limited",
      { user: fingerprint(user.id), via: "totp" },
      "warn",
    );
    return { error: limited };
  }
  const factor = await verifiedTotpFactor(supabase);
  if (!factor) {
    redirect(await afterAuthPath(supabase));
  }
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (code.length < 6) {
    return { error: "Enter the 6-digit code from your authenticator." };
  }
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId: factor.id,
  });
  if (challengeError || !challenge) {
    return { error: "Could not check that code. Try again." };
  }
  const { error } = await supabase.auth.mfa.verify({
    factorId: factor.id,
    challengeId: challenge.id,
    code,
  });
  if (error) {
    securityLog(
      "mfa_verify_failed",
      { user: fingerprint(user.id), via: "totp" },
      "warn",
    );
    return { error: "That code is wrong or expired." };
  }
  redirect(await afterAuthPath(supabase));
}

export async function verifyMfaRecovery(formData: FormData): Promise<Ok> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Log in first." };
  const limited = await rateLimitAction("mfaVerify", user.id);
  if (limited) {
    securityLog(
      "mfa_verify_rate_limited",
      { user: fingerprint(user.id), via: "recovery" },
      "warn",
    );
    return { error: limited };
  }
  const raw = String(formData.get("recovery") ?? "");
  if (raw.trim().length < 8) {
    return { error: "Enter a recovery code." };
  }
  const ok = await takeRecoveryCode(user.id, raw);
  if (!ok) {
    securityLog(
      "mfa_verify_failed",
      { user: fingerprint(user.id), via: "recovery" },
      "warn",
    );
    return { error: "That recovery code is wrong or already used." };
  }
  const removed = await adminDeleteTotpFactors(user.id);
  if (!removed) {
    securityLog(
      "mfa_recovery_factor_delete_failed",
      { user: fingerprint(user.id) },
      "error",
    );
    return {
      error:
        "Could not turn off the authenticator app. Try again. If you stay locked out, contact support — that recovery code was used.",
    };
  }
  await clearRecoveryCodes(user.id);
  await supabase.auth.refreshSession();
  redirect(await afterAuthPath(supabase));
}

export async function signOutOtherSessions(): Promise<Ok> {
  const { supabase } = await requireVendor();
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) return { error: error.message };
  return { error: null };
}

export async function exportAccountData(): Promise<{
  error: string | null;
  json?: string;
  filename?: string;
}> {
  const { supabase, user, profile } = await requireVendor();
  const vendor = user.id;
  const [
    services,
    hours,
    blocks,
    bookings,
    payout,
    review,
    quotes,
    faqs,
    categories,
    packs,
    series,
  ] = await Promise.all([
    supabase.from("services").select("name, duration_min, price_cents, deposit_percent, active").eq("vendor_id", vendor),
    supabase.from("availability").select("weekday, start_min, end_min").eq("vendor_id", vendor),
    supabase.from("time_blocks").select("starts_at, ends_at, reason").eq("vendor_id", vendor),
    supabase
      .from("bookings")
      .select(
        "customer_name, customer_email, customer_phone, starts_at, ends_at, status, deposit_cents, created_at",
      )
      .eq("vendor_id", vendor),
    supabase
      .from("payout_accounts")
      .select("bank_code, account_number, account_name")
      .eq("vendor_id", vendor)
      .maybeSingle(),
    supabase.from("held_reviews").select("body, display_name, trade, city, rating, publish").eq("vendor_id", vendor).maybeSingle(),
    supabase.from("page_testimonials").select("quote, attribution, detail, sort_order").eq("vendor_id", vendor),
    supabase.from("page_faqs").select("question, answer, sort_order").eq("vendor_id", vendor),
    supabase.from("service_categories").select("name, sort_order").eq("vendor_id", vendor),
    supabase.from("client_packages").select("customer_email, customer_name, total_sessions, used_sessions, status, created_at").eq("vendor_id", vendor),
    supabase.from("booking_series").select("customer_email, repeat_kind, occurrence_count, status, created_at").eq("vendor_id", vendor),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    account: {
      email: user.email ?? null,
      name: profile.display_name,
      slug: profile.slug,
      country: profile.country,
      currency: profile.currency,
      timezone: profile.timezone,
      whatsapp: profile.whatsapp,
      bio: profile.bio,
      page: profile.slug ? `https://www.bookheld.app/book/${profile.slug}` : null,
    },
    bank: payout.error ? null : (payout.data ?? null),
    packages: services.error ? [] : (services.data ?? []),
    hours: hours.error ? [] : (hours.data ?? []),
    closedDays: blocks.error ? [] : (blocks.data ?? []),
    bookings: bookings.error ? [] : (bookings.data ?? []),
    review: review.error ? null : (review.data ?? null),
    quotes: quotes.error ? [] : (quotes.data ?? []),
    questions: faqs.error ? [] : (faqs.data ?? []),
    categories: categories.error ? [] : (categories.data ?? []),
    clientPackages: packs.error ? [] : (packs.data ?? []),
    repeating: series.error ? [] : (series.data ?? []),
  };

  return {
    error: null,
    json: JSON.stringify(payload, null, 2),
    filename: `held-${profile.slug || "account"}-data.json`,
  };
}

export async function deleteHeldAccount(formData: FormData): Promise<Ok> {
  const { supabase, user, profile } = await requireVendor();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  if (!profile.slug || slug !== profile.slug) {
    return { error: "Type your page link exactly to close the account." };
  }

  const factor = await verifiedTotpFactor(supabase);
  if (factor) {
    const code = String(formData.get("code") ?? "").replace(/\s/g, "");
    if (code.length < 6) {
      return { error: "Enter the 6-digit code from your authenticator." };
    }
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: factor.id,
    });
    if (challengeError || !challenge) {
      return { error: "Could not check that code. Try again." };
    }
    const { error } = await supabase.auth.mfa.verify({
      factorId: factor.id,
      challengeId: challenge.id,
      code,
    });
    if (error) return { error: "That code is wrong or expired." };
  }

  if (profile.paystack_subscription_code && profile.paystack_email_token) {
    try {
      await disablePaystackSubscription(
        profile.paystack_subscription_code,
        profile.paystack_email_token,
      );
    } catch {
      // Close the Held page even if Paystack does not answer.
    }
  }

  if (!isServiceRoleConfigured()) {
    return { error: "Could not close the account from here. Write to hello@bookheld.app." };
  }

  const admin = createAdminSupabase();
  try {
    const folder = await admin.storage.from("page-photos").list(user.id);
    const paths = (folder.data ?? []).map((file) => `${user.id}/${file.name}`);
    if (paths.length) await admin.storage.from("page-photos").remove(paths);
  } catch {
    // Auth delete still proceeds.
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  await supabase.auth.signOut();
  redirect("/");
}
