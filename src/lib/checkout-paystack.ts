import { initializePaystack } from "@/lib/paystack";
import { paystackBookingMetadata } from "@/lib/paystack-confirm";
import type { createAdminSupabase } from "@/lib/supabase/admin";

export async function studioSubaccount(
  admin: ReturnType<typeof createAdminSupabase>,
  vendorId: string,
) {
  const { data, error } = await admin
    .from("payout_accounts")
    .select("paystack_subaccount")
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (error) return null;
  return (data?.paystack_subaccount as string | null) ?? null;
}

export async function paystackCheckoutUrl(input: {
  origin: string;
  slug: string;
  bookingId: string;
  vendorId: string;
  email: string;
  amount: number;
  currency: string;
  subaccount: string;
  allowHeldFallback?: boolean;
  chargeAmount?: number;
  chargeCurrency?: string;
}) {
  const reference = `held_${input.bookingId.replace(/-/g, "")}`;
  const session = await initializePaystack({
    email: input.email,
    amount: input.amount,
    currency: input.currency,
    reference,
    callbackUrl: `${input.origin}/book/${input.slug}/success?reference=${reference}`,
    metadata: paystackBookingMetadata({
      bookingId: input.bookingId,
      kind: "deposit",
      slug: input.slug,
      vendorId: input.vendorId,
      chargeCurrency: input.chargeCurrency ?? input.currency,
      chargeAmount: input.chargeAmount ?? input.amount,
    }),
    subaccount: input.subaccount,
    allowHeldFallback: input.allowHeldFallback,
  });
  return session.authorization_url;
}
