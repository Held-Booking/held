import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MfaVerifyForm } from "@/components/auth/MfaVerifyForm";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { sessionNeedsMfa } from "@/lib/mfa";
import { NOINDEX } from "@/lib/seo";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Authenticator", robots: NOINDEX };
export const dynamic = "force-dynamic";

export default async function LoginVerifyPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!(await sessionNeedsMfa(supabase))) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("slug")
      .eq("id", user.id)
      .maybeSingle();
    redirect(profile?.slug ? "/dashboard" : "/onboarding");
  }
  const lang = await getLang();
  const t = dict(lang);
  return <MfaVerifyForm lang={lang} nav={t.nav} />;
}
