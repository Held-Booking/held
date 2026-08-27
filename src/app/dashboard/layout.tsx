import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { SetupNotice } from "@/components/dashboard/SetupNotice";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seo";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isMissingSchema } from "@/lib/supabase/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = { robots: NOINDEX };

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    const lang = await getLang();
    const t = dict(lang);
    return (
      <DashboardShell lang={lang} labels={shellLabels(t.dash)}>
        <SetupNotice
          title="Keys missing"
          body="Held needs a .env.local file with your Supabase URL and anon key. The URL must start with https://"
        />
      </DashboardShell>
    );
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("slug")
    .eq("id", user.id)
    .maybeSingle();

  if (isMissingSchema(error?.message)) {
    const lang = await getLang();
    const t = dict(lang);
    return (
      <DashboardShell lang={lang} labels={shellLabels(t.dash)}>
        <SetupNotice
          title="Tables missing"
          body="The SQL has to run inside your Supabase project. sqliteonline.com is a different database, so those tables never existed here."
        />
      </DashboardShell>
    );
  }

  if (!profile?.slug) redirect("/onboarding");

  const lang = await getLang();
  const t = dict(lang);
  return (
    <DashboardShell lang={lang} labels={shellLabels(t.dash)}>
      {children}
    </DashboardShell>
  );
}

function shellLabels(dash: {
  today: string;
  bookings: string;
  packages: string;
  storefront: string;
  hours: string;
  billing: string;
  settings: string;
  logout: string;
  menu: string;
  close: string;
}) {
  return {
    today: dash.today,
    bookings: dash.bookings,
    packages: dash.packages,
    storefront: dash.storefront,
    hours: dash.hours,
    billing: dash.billing,
    settings: dash.settings,
    logout: dash.logout,
    menu: dash.menu,
    close: dash.close,
  };
}
