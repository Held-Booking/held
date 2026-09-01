import type { Metadata } from "next";
import { DashboardShell, type DashLabels } from "@/components/dashboard/DashboardShell";
import { SetupNotice } from "@/components/dashboard/SetupNotice";
import { ReviewPrompt } from "@/components/dashboard/ReviewPrompt";
import { proTerms } from "@/lib/terms";
import { loadDashRail } from "@/lib/dashboard-rail";
import { dict, type Messages } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seo";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isMissingSchema } from "@/lib/supabase/errors";
import { loadVendor, requireVendor } from "@/lib/supabase/vendor";
import { shouldAskHeldReview } from "@/lib/reviews";
import { sessionNeedsMfa } from "@/lib/mfa";
import { getDashTheme } from "@/lib/theme-server";
import { redirect } from "next/navigation";

export const metadata: Metadata = { robots: NOINDEX };

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [lang, theme] = await Promise.all([getLang(), getDashTheme()]);
  const t = dict(lang);
  const labels = shellLabels(t.dash);

  if (!isSupabaseConfigured()) {
    return (
      <DashboardShell
        lang={lang}
        labels={labels}
        displayName="Held"
        pageHref="/"
        theme={theme}
        rail={null}
      >
        <SetupNotice
          title="Keys missing"
          body="Held needs a .env.local file with your Supabase URL and anon key. The URL must start with https://"
        />
      </DashboardShell>
    );
  }

  const { user, profile, schemaError } = await loadVendor();
  if (!user) redirect("/login");
  if (!profile && isMissingSchema(schemaError)) {
    return (
      <DashboardShell
        lang={lang}
        labels={labels}
        displayName="Held"
        pageHref="/"
        theme={theme}
        rail={null}
      >
        <SetupNotice
          title="Tables missing"
          body="The SQL has to run inside your Supabase project. sqliteonline.com is a different database, so those tables never existed here."
        />
      </DashboardShell>
    );
  }

  if (!profile?.slug) redirect("/onboarding");

  const vendor = await requireVendor();
  if (await sessionNeedsMfa(vendor.supabase)) {
    redirect("/login/verify");
  }
  const terms = proTerms(vendor.profile.booking_terms);
  const navLabels = {
    ...labels,
    packages: terms.packages,
    bookings: terms.bookings,
  };
  const [rail, reviewPrompt] = await Promise.all([
    loadDashRail({
      supabase: vendor.supabase,
      profile: vendor.profile,
      labels: {
        yourPage: t.dash.yourPage,
        view: t.dash.view,
        copy: t.dash.copy,
        copied: t.dash.copied,
        share: t.dash.share,
        shareEmail: t.dash.shareEmail,
        getStarted: t.dash.getStarted,
        done: t.dash.done,
        open: t.dash.open,
        next: t.dash.next,
        help: t.footer.help,
        upgrade: t.dash.upgrade,
        addPackage: t.dash.addPackage,
        setHours: t.dash.setHours,
        addBank: t.dash.addBank,
        connectGoogle: t.dash.connectGoogle,
        addWa: t.dash.addWa,
        addLock: t.dash.addLock,
        billing: t.dash.billing,
      },
    }),
    shouldAskHeldReview(vendor.supabase, vendor.user.id),
  ]);

  return (
    <DashboardShell
      lang={lang}
      labels={navLabels}
      displayName={vendor.profile.display_name || "Held"}
      photoUrl={vendor.profile.logo_url}
      pageHref={`/book/${vendor.profile.slug}`}
      theme={theme}
      rail={rail}
    >
      {children}
      {reviewPrompt.ask ? (
        <ReviewPrompt
          key={reviewPrompt.at ?? "held-review"}
          displayName={vendor.profile.display_name || ""}
        />
      ) : null}
    </DashboardShell>
  );
}

function shellLabels(dash: Messages["dash"]): DashLabels {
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
    more: dash.more,
    upgrade: dash.upgrade,
    view: dash.view,
    theme: dash.theme,
    themeLight: dash.themeLight,
    themeDark: dash.themeDark,
    themeSystem: dash.themeSystem,
  };
}
