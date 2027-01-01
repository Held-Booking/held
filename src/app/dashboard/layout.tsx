import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell, type DashLabels } from "@/components/dashboard/DashboardShell";
import { DashRightRail } from "@/components/dashboard/DashRightRail";
import { DashTodo } from "@/components/dashboard/DashTodo";
import { DashTodoGate } from "@/components/dashboard/DashTodoGate";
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
import { effectivePlanTier } from "@/lib/plan";
import { shouldAskHeldReview } from "@/lib/reviews";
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
      <Suspense fallback={null}>
    <DashboardShell
        lang={lang}
        labels={labels}
        displayName="Held"
        pageHref="/"
        theme={theme}
      >
        <SetupNotice
          title="Keys missing"
          body="Held needs a .env.local file with your Supabase URL and anon key. The URL must start with https://"
        />
      </DashboardShell>
      </Suspense>
    );
  }

  const { user, profile, schemaError } = await loadVendor();
  if (!user) redirect("/login");
  if (!profile && isMissingSchema(schemaError)) {
    return (
      <Suspense fallback={null}>
    <DashboardShell
        lang={lang}
        labels={labels}
        displayName="Held"
        pageHref="/"
        theme={theme}
      >
        <SetupNotice
          title="Tables missing"
          body="The SQL has to run inside your Supabase project. sqliteonline.com is a different database, so those tables never existed here."
        />
      </DashboardShell>
      </Suspense>
    );
  }

  if (!profile?.slug) redirect("/onboarding");

  // requireVendor is request-cached and already enforces MFA.
  const vendor = await requireVendor();
  const terms = proTerms(vendor.profile.booking_terms);
  const navLabels = {
    ...labels,
    packages: terms.packages,
    bookings: terms.bookings,
  };
  const railLabels = {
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
    addPolicy: t.dash.addPolicy,
    addPhoto: t.dash.addPhoto,
    billing: t.dash.billing,
  };

  const planName =
    effectivePlanTier({
      plan_status: vendor.profile.plan_status,
      plan_expires_at: vendor.profile.plan_expires_at,
      plan_tier: vendor.profile.plan_tier,
    }) === "pro"
      ? ("Pro" as const)
      : ("Free" as const);

  return (
    <Suspense fallback={null}>
    <DashboardShell
      lang={lang}
      labels={navLabels}
      displayName={vendor.profile.display_name || "Held"}
      photoUrl={vendor.profile.logo_url}
      pageHref={`/book/${vendor.profile.slug}`}
      theme={theme}
      planName={planName}
      railSlot={
        <Suspense fallback={<RailFallback />}>
          <DashRailSlot
            labels={railLabels}
            supabase={vendor.supabase}
            profile={vendor.profile}
          />
        </Suspense>
      }
      todoSlot={
        <Suspense fallback={null}>
          <DashTodoGate>
            <DashTodoSlot
              labels={railLabels}
              title={t.dash.todoTitle}
              openLabel={t.dash.open}
              supabase={vendor.supabase}
              profile={vendor.profile}
            />
          </DashTodoGate>
        </Suspense>
      }
    >
      {children}
      <Suspense fallback={null}>
        <ReviewPromptSlot
          supabase={vendor.supabase}
          vendorId={vendor.user.id}
          displayName={vendor.profile.display_name || ""}
        />
      </Suspense>
    </DashboardShell>
    </Suspense>
  );
}

async function DashRailSlot({
  labels,
  supabase,
  profile,
}: {
  labels: Parameters<typeof loadDashRail>[0]["labels"];
  supabase: Awaited<ReturnType<typeof requireVendor>>["supabase"];
  profile: Awaited<ReturnType<typeof requireVendor>>["profile"];
}) {
  const rail = await loadDashRail({ supabase, profile, labels });
  return (
    <DashRightRail
      rail={rail}
      className="min-w-0 px-3 sm:px-0 lg:sticky lg:top-3 lg:w-[17.5rem] lg:shrink-0"
    />
  );
}

async function DashTodoSlot({
  labels,
  title,
  openLabel,
  supabase,
  profile,
}: {
  labels: Parameters<typeof loadDashRail>[0]["labels"];
  title: string;
  openLabel: string;
  supabase: Awaited<ReturnType<typeof requireVendor>>["supabase"];
  profile: Awaited<ReturnType<typeof requireVendor>>["profile"];
}) {
  const rail = await loadDashRail({ supabase, profile, labels });
  return <DashTodo steps={rail.steps} title={title} openLabel={openLabel} />;
}

async function ReviewPromptSlot({
  supabase,
  vendorId,
  displayName,
}: {
  supabase: Awaited<ReturnType<typeof requireVendor>>["supabase"];
  vendorId: string;
  displayName: string;
}) {
  const reviewPrompt = await shouldAskHeldReview(supabase, vendorId);
  if (!reviewPrompt.ask) return null;
  return (
    <ReviewPrompt
      key={reviewPrompt.at ?? "held-review"}
      displayName={displayName}
    />
  );
}

function RailFallback() {
  return (
    <aside
      className="hidden min-h-[12rem] min-w-0 animate-pulse rounded-2xl bg-mist lg:sticky lg:top-3 lg:block lg:w-[17.5rem] lg:shrink-0"
      aria-hidden
    />
  );
}

function shellLabels(dash: Messages["dash"]): DashLabels {
  return {
    today: dash.today,
    bookings: dash.bookings,
    packages: dash.packages,
    storefront: dash.storefront,
    hours: dash.hours,
    clients: dash.clients,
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
