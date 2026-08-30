import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Reset password",
  description: "Reset the password for your Held booking page.",
  path: "/forgot-password",
  index: false,
});

export default async function ForgotPasswordPage() {
  const lang = await getLang();
  const t = dict(lang);
  return <ForgotPasswordForm lang={lang} nav={t.nav} copy={t.auth} />;
}
