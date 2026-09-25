import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { AuthForm } from "@/components/auth/AuthForm";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = pageMeta({
  title: "Sign up",
  description:
    "Get your Held booking page. Start on Free — $0/month with a 5% Held fee on successful payments. Upgrade to Pro for $12/month and 0% Held fee.",
  path: "/signup",
  index: false,
});

export default async function SignupPage() {
  const lang = await getLang();
  const t = dict(lang);
  return <AuthForm mode="signup" lang={lang} nav={t.nav} copy={t.auth} />;
}
