import type { Metadata } from "next";
import { BillingPanel } from "@/components/dashboard/BillingPanel";
import {
  effectivePlanTier,
  parsePlanTier,
  planDaysLeft,
  planIsLive,
} from "@/lib/plan";
import { requireVendor } from "@/lib/supabase/vendor";

export const metadata: Metadata = { title: "Billing" };
export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const { supabase, user, profile } = await requireVendor();
  const expiresAt = profile.plan_expires_at;
  const planProfile = {
    plan_status: profile.plan_status,
    plan_expires_at: expiresAt,
    plan_tier: profile.plan_tier,
  };
  const tier = effectivePlanTier(planProfile);
  const live = tier === "pro" && planIsLive(expiresAt);
  const paid = tier === "pro";

  const expiresLabel = expiresAt
    ? new Date(expiresAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "-";

  let freeFeesThisMonthCents: number | null = null;
  let feeCurrency: string | null = null;
  if (tier === "free") {
    const since = new Date();
    since.setUTCDate(1);
    since.setUTCHours(0, 0, 0, 0);
    const { data: bookings } = await supabase
      .from("bookings")
      .select("id")
      .eq("vendor_id", user.id);
    const ids = (bookings ?? []).map((row) => row.id as string);
    if (ids.length > 0) {
      const { data: pays } = await supabase
        .from("payments")
        .select("held_fee_cents, amount_cents, status, created_at")
        .in("booking_id", ids)
        .eq("status", "paid")
        .gte("created_at", since.toISOString());
      const rows = (pays ?? []).filter(
        (row) => row.held_fee_cents != null && Number(row.held_fee_cents) >= 0,
      );
      if (rows.length > 0) {
        freeFeesThisMonthCents = rows.reduce(
          (sum, row) => sum + Number(row.held_fee_cents ?? 0),
          0,
        );
        feeCurrency = (profile.currency as string) || null;
      }
    }
  }

  return (
    <BillingPanel
      live={live}
      paid={paid}
      status={profile.plan_status}
      interval={profile.plan_interval}
      tier={parsePlanTier(profile.plan_tier) === "pro" && paid ? "pro" : tier}
      daysLeft={planDaysLeft(expiresAt)}
      expiresLabel={expiresLabel}
      freeFeesThisMonthCents={freeFeesThisMonthCents}
      feeCurrency={feeCurrency}
    />
  );
}
