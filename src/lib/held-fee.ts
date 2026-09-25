import {
  calculateHeldFeeCents,
  heldPlatformFeePercent,
  type PlanProfile,
} from "@/lib/plan";
import { syncSubaccountHeldFee } from "@/lib/paystack";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Push the vendor's current Held platform fee % to their Paystack subaccount.
 * Call after plan changes and when saving a bank account.
 */
export async function applyHeldFeeToSubaccount(vendorId: string) {
  const admin = createAdminSupabase();
  const { data: profile } = await admin
    .from("profiles")
    .select("display_name, plan_status, plan_expires_at, plan_tier")
    .eq("id", vendorId)
    .maybeSingle();
  if (!profile) return { ok: false as const, error: "Profile not found." };

  const { data: payout } = await admin
    .from("payout_accounts")
    .select("paystack_subaccount, bank_code, account_number, account_name")
    .eq("vendor_id", vendorId)
    .maybeSingle();

  const code = payout?.paystack_subaccount as string | null | undefined;
  const bankCode = payout?.bank_code as string | null | undefined;
  const accountNumber = payout?.account_number as string | null | undefined;
  if (!code || !bankCode || !accountNumber) {
    return { ok: true as const, skipped: true as const };
  }

  const percent = heldPlatformFeePercent(profile as PlanProfile);
  try {
    await syncSubaccountHeldFee({
      code,
      businessName:
        (profile.display_name as string) ||
        (payout?.account_name as string) ||
        "Held page",
      bankCode,
      accountNumber,
      percentageCharge: percent,
    });
    return { ok: true as const, percent };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Could not sync Held fee.",
    };
  }
}

export { calculateHeldFeeCents, heldPlatformFeePercent };
