import { cache } from "react";
import { PAYSTACK_COUNTRIES } from "@/lib/gateways";
import { pagePathLabel } from "@/lib/page-url";
import { publicAppUrl } from "@/lib/origin";
import { effectivePlanTier, planDaysLeft, planIsLive } from "@/lib/plan";
import { requireVendor, type VendorProfile } from "@/lib/supabase/vendor";
import { verifiedTotpFactor } from "@/lib/mfa";
import { formatWhen } from "@/lib/when";

export type DashRailStep = {
  href: string;
  label: string;
  done: boolean;
};

export type DashRailModel = {
  yourPage: string;
  pagePath: string;
  pageUrl: string;
  viewHref: string;
  viewLabel: string;
  copyLabel: string;
  copiedLabel: string;
  shareHref: string;
  shareLabel: string;
  emailHref: string;
  emailLabel: string;
  getStarted: string;
  done: string;
  open: string;
  nextLabel: string;
  helpLabel: string;
  helpHref: string;
  upgradeLabel: string;
  upgradeHref: string;
  steps: DashRailStep[];
  next: { name: string; detail: string } | null;
  planTitle: string;
  planName: "Free" | "Pro";
  planBody: string | null;
  planUrgent: boolean;
  planCtaLabel: string;
};

type Db = Awaited<ReturnType<typeof requireVendor>>["supabase"];

export const loadDashRail = cache(async function loadDashRail({
  supabase,
  profile,
  labels,
}: {
  supabase: Db;
  profile: VendorProfile;
  labels: {
    yourPage: string;
    view: string;
    copy: string;
    copied: string;
    share: string;
    shareEmail: string;
    getStarted: string;
    done: string;
    open: string;
    next: string;
    help: string;
    upgrade: string;
    addPackage: string;
    setHours: string;
    addBank: string;
    connectGoogle: string;
    addWa: string;
    addLock: string;
    addPolicy: string;
    addPhoto: string;
    billing: string;
  };
}): Promise<DashRailModel> {
  const origin = publicAppUrl();
  const pageUrl = `${origin}/book/${profile.slug}`;
  const name = profile.display_name || "Held";
  const shareText = `Book with ${name}: ${pageUrl}`;
  const shareHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const emailHref = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(`Book with ${name}`)}&body=${encodeURIComponent(pageUrl)}`;
  const country = (profile.country || "NG").toUpperCase();
  const needsBank =
    PAYSTACK_COUNTRIES.has(country) && !profile.paystack_subaccount;
  const timezone = profile.timezone || "Africa/Lagos";
  const now = new Date();

  const [
    { count: packageCount },
    { count: hourCount },
    { data: nextBooking },
    totp,
    policyRow,
  ] = await Promise.all([
    supabase
      .from("services")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", profile.id),
    supabase
      .from("availability")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", profile.id),
    supabase
      .from("bookings")
      .select("customer_name, starts_at, services(name)")
      .eq("vendor_id", profile.id)
      .eq("status", "confirmed")
      .gte("starts_at", now.toISOString())
      .order("starts_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    verifiedTotpFactor(supabase),
    supabase
      .from("profiles")
      .select("cancel_policy")
      .eq("id", profile.id)
      .maybeSingle(),
  ]);

  const steps: DashRailStep[] = [
    {
      done: (packageCount ?? 0) > 0,
      href: "/dashboard/services",
      label: labels.addPackage,
    },
    {
      done: (hourCount ?? 0) > 0,
      href: "/dashboard/settings?panel=hours",
      label: labels.setHours,
    },
    {
      done: !needsBank,
      href: "/dashboard/settings?panel=bank",
      label: labels.addBank,
    },
    {
      done: Boolean(profile.google_refresh_token),
      href: "/dashboard/settings?panel=calendars",
      label: labels.connectGoogle,
    },
    {
      done: Boolean(profile.whatsapp),
      href: "/dashboard/settings?panel=account",
      label: labels.addWa,
    },
    {
      done: Boolean(totp),
      href: "/dashboard/settings?panel=login",
      label: labels.addLock,
    },
    {
      done: Boolean((profile.logo_url || "").trim()),
      href: "/dashboard/storefront",
      label: labels.addPhoto,
    },
    {
      done: Boolean(
        ((policyRow.data as { cancel_policy?: string | null } | null)?.cancel_policy || "").trim(),
      ),
      href: "/dashboard/storefront",
      label: labels.addPolicy,
    },
  ];

  const nextService = nextBooking?.services as
    | { name?: string }
    | { name?: string }[]
    | null
    | undefined;
  const nextName = Array.isArray(nextService)
    ? nextService[0]?.name
    : nextService?.name;

  const live = planIsLive(profile.plan_expires_at);
  const daysLeft = planDaysLeft(profile.plan_expires_at);
  const commercial = effectivePlanTier({
    plan_status: profile.plan_status,
    plan_expires_at: profile.plan_expires_at,
    plan_tier: profile.plan_tier,
  });
  const planName: "Free" | "Pro" = commercial === "pro" ? "Pro" : "Free";
  let planBody: string | null = null;
  if (planName === "Pro") {
    const interval =
      profile.plan_interval === "yearly" ? "$99/year" : "$12/month";
    planBody = `You are on Pro (${interval}). 0% Held fee on successful payments.${
      profile.plan_status === "canceled"
        ? ` After ${daysLeft} day${daysLeft === 1 ? "" : "s"}, Free (5% Held fee) applies to new payments.`
        : ""
    }`;
  } else if (profile.plan_status === "past_due") {
    planBody =
      "Pro payment failed. You are on Free: 5% Held fee on successful payments.";
  } else {
    planBody =
      "You are on Free. 5% Held fee on successful payments. Upgrade to Pro for $12/month and 0% Held fee.";
  }

  return {
    yourPage: labels.yourPage,
    pagePath: pagePathLabel(origin, profile.slug),
    pageUrl,
    viewHref: `/book/${profile.slug}`,
    viewLabel: labels.view,
    copyLabel: labels.copy,
    copiedLabel: labels.copied,
    shareHref,
    shareLabel: labels.share,
    emailHref,
    emailLabel: labels.shareEmail,
    getStarted: labels.getStarted,
    done: labels.done,
    open: labels.open,
    nextLabel: labels.next,
    helpLabel: labels.help,
    helpHref: "/help",
    upgradeLabel: labels.upgrade,
    upgradeHref: "/dashboard/billing",
    steps,
    next: nextBooking
      ? {
          name: (nextBooking.customer_name as string) || "",
          detail: `${nextName ?? "Package"} · ${formatWhen(nextBooking.starts_at as string, timezone)}`,
        }
      : null,
    planTitle: `Plan: ${planName}`,
    planName,
    planBody,
    planUrgent:
      profile.plan_status === "past_due" ||
      (planName === "Pro" &&
        profile.plan_status === "canceled" &&
        live &&
        daysLeft <= 7),
    planCtaLabel: planName === "Pro" ? "Manage plan" : labels.upgrade,
  };
});
