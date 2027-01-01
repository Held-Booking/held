"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { heldEmail, welcomeMail } from "@/lib/email";
import { sendMail } from "@/lib/mail";
import { publicAppUrl, trustedAppOrigin } from "@/lib/origin";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isResendConfigured,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { createServerSupabase } from "@/lib/supabase/server";
import { dbErrorMessage } from "@/lib/supabase/errors";
import { detectCountry, starterPriceCents } from "@/lib/region";
import { parseMeetingKind } from "@/lib/meeting-kind";
import { isValidSlug, slugify } from "@/lib/slug";
import { notifyAccountChange } from "@/lib/account-mail";
import { requireAal2, sessionNeedsMfa } from "@/lib/mfa";
import { rateLimitAction } from "@/lib/security/action-guard";
import { sanitizeEmail, sanitizePlainText } from "@/lib/security/sanitize";

type AuthResult = { error: string | null; confirm?: boolean };

function authErrorMessage(message: string) {
  const text = message.toLowerCase();
  if (text.includes("already registered")) {
    return "If that email can open a page, check the inbox. If you already have a page, log in.";
  }
  if (text.includes("invalid login")) {
    return "Email or password is wrong.";
  }
  if (text.includes("session") || text.includes("not authenticated")) {
    return "This reset link expired. Request a new one.";
  }
  if (text.includes("rate limit") || text.includes("email rate")) {
    return "Too many signup emails from this project. Wait about an hour, or log in with the account you already have.";
  }
  return message;
}

export async function signUp(formData: FormData): Promise<AuthResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Add your Supabase keys in .env.local first." };
  }

  const limited = await rateLimitAction("signUp");
  if (limited) return { error: limited };

  const email = sanitizeEmail(formData.get("email"));
  const password = sanitizePlainText(formData.get("password"), 128);

  if (!email || password.length < 8) {
    return { error: "Use a real email and at least 8 characters." };
  }

  const supabase = await createServerSupabase();
  const origin = trustedAppOrigin({ headers: await headers() });
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });

  if (error) return { error: authErrorMessage(error.message) };

  if (!data.session) {
    return { error: null, confirm: true };
  }

  redirect("/onboarding");
}

export async function signIn(formData: FormData): Promise<AuthResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Add your Supabase keys in .env.local first." };
  }

  const limited = await rateLimitAction("signIn");
  if (limited) return { error: limited };

  const email = sanitizeEmail(formData.get("email"));
  const password = sanitizePlainText(formData.get("password"), 128);

  if (!email || !password) {
    return { error: "Email or password is wrong." };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: authErrorMessage(error.message) };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  if (await sessionNeedsMfa(supabase)) {
    redirect("/login/verify");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("slug")
    .eq("id", user.id)
    .maybeSingle();

  redirect(profile?.slug ? "/dashboard" : "/onboarding");
}

export async function requestPasswordReset(formData: FormData): Promise<AuthResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Add your Supabase keys in .env.local first." };
  }

  const limited = await rateLimitAction("passwordReset");
  if (limited) return { error: limited };

  const email = sanitizeEmail(formData.get("email"));
  if (!email) {
    return { error: "Enter the email on your page." };
  }

  const origin = trustedAppOrigin({ headers: await headers() });
  const redirectTo = `${origin}/auth/reset`;
  let sent = false;

  if (isResendConfigured() && isServiceRoleConfigured()) {
    try {
      const admin = createAdminSupabase();
      const { data, error } = await admin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo },
      });
      const token = data?.properties?.hashed_token;
      const link = token
        ? `${origin}/auth/reset?token_hash=${encodeURIComponent(token)}&type=recovery`
        : data?.properties?.action_link;
      if (!error && link) {
        await sendMail({
          to: email,
          ...heldEmail({
            subject: "Reset your Held password",
            preview: "Use this link to choose a new password. It expires soon.",
            heading: "Reset your password",
            intro: "Use the button below to choose a new password for your Held account. This link expires soon.",
            cta: { label: "Reset password", href: link },
            note: "If you did not request a password reset, you can ignore this message. Your password will remain unchanged.",
          }),
        });
        sent = true;
      }
    } catch {
      sent = false;
    }
  }

  if (!sent) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    if (error) {
      const text = error.message.toLowerCase();
      if (text.includes("rate limit") || text.includes("email rate")) {
        return { error: "Too many reset emails. Wait a bit, then try again." };
      }
    }
  }

  const jar = await cookies();
  jar.set("held_password_reset", "1", {
    httpOnly: false,
    maxAge: 60 * 60,
    path: "/",
    sameSite: "lax",
  });

  return { error: null, confirm: true };
}

export async function updatePassword(formData: FormData): Promise<AuthResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Add your Supabase keys in .env.local first." };
  }

  const password = sanitizePlainText(formData.get("password"), 128);
  if (password.length < 8) {
    return { error: "Use at least 8 characters." };
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "This reset link expired. Request a new one." };
  }

  const stay = String(formData.get("stay") ?? "") === "1";
  if (stay) {
    const stepped = await requireAal2(supabase);
    if (stepped) return stepped;
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: authErrorMessage(error.message) };

  await notifyAccountChange({ to: user.email, kind: "password" });

  if (!stay) await supabase.auth.signOut();
  return { error: null, confirm: true };
}

export async function signOut() {
  if (!isSupabaseConfigured()) redirect("/");
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/");
}

export async function completeOnboarding(formData: FormData) {
  if (!isSupabaseConfigured()) {
    return { error: "Add your Supabase keys in .env.local first." };
  }

  const displayName = String(formData.get("displayName") ?? "").trim();
  const slug = slugify(String(formData.get("slug") ?? displayName));

  if (displayName.length < 2) {
    return { error: "Give the page a name." };
  }
  if (!isValidSlug(slug)) {
    return { error: "Pick a short link with letters and numbers only." };
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: taken } = await supabase
    .from("profiles")
    .select("id")
    .eq("slug", slug)
    .neq("id", user.id)
    .maybeSingle();

  if (taken) return { error: "That link is taken." };

  const headerStore = await headers();
  const detected = detectCountry({
    formCountry: String(formData.get("country") ?? ""),
    timezone: String(formData.get("timezone") ?? ""),
    headerCountry:
      headerStore.get("x-vercel-ip-country") || headerStore.get("cf-ipcountry"),
  });

  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    display_name: displayName,
    slug,
    country: detected.id,
    currency: detected.currency,
    timezone: detected.timezone,
    onboarded_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  if (error) return { error: dbErrorMessage(error.message) };

  // Plan columns are locked to the service role. New free pages stay active.
  if (isServiceRoleConfigured()) {
    await createAdminSupabase()
      .from("profiles")
      .update({
        plan_status: "active",
        plan_tier: "free",
        plan_expires_at: new Date("2099-12-31T00:00:00.000Z").toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id)
      .eq("plan_tier", "free")
      .eq("plan_status", "trialing");
  }

  const seed = String(formData.get("seedStarter") ?? "") === "1";
  if (seed) {
    const meetingKind = parseMeetingKind(formData.get("meetingKind"));
    const pack: Record<string, unknown> = {
      vendor_id: user.id,
      name: "Session",
      duration_min: 60,
      price_cents: starterPriceCents(detected.currency),
      deposit_percent: 30,
      active: true,
    };
    if (meetingKind) pack.meeting_kind = meetingKind;
    const seeded = await supabase.from("services").insert(pack);
    if (seeded.error && meetingKind) {
      delete pack.meeting_kind;
      await supabase.from("services").insert(pack);
    }
    await supabase.from("availability").insert(
      [1, 2, 3, 4, 5].map((weekday) => ({
        vendor_id: user.id,
        weekday,
        start_min: 9 * 60,
        end_min: 18 * 60,
      })),
    );
  }

  if (isResendConfigured() && user.email) {
    try {
      const origin = publicAppUrl();
      await sendMail({
        to: user.email,
        ...welcomeMail({
          name: displayName,
          pageUrl: `${origin}/book/${slug}`,
          dashboardUrl: `${origin}/dashboard`,
        }),
      });
    } catch {
      // Onboarding still completes if welcome mail does not send.
    }
  }

  if (String(formData.get("after") ?? "") === "google") {
    redirect("/api/google/start");
  }
  redirect("/dashboard");
}
