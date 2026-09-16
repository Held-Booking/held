import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";

export type ProfileSecrets = {
  google_refresh_token: string | null;
  zoom_refresh_token: string | null;
  paystack_customer_code: string | null;
  paystack_subscription_code: string | null;
  paystack_email_token: string | null;
};

const EMPTY: ProfileSecrets = {
  google_refresh_token: null,
  zoom_refresh_token: null,
  paystack_customer_code: null,
  paystack_subscription_code: null,
  paystack_email_token: null,
};

function asSecrets(row: Record<string, unknown> | null | undefined): ProfileSecrets {
  if (!row) return { ...EMPTY };
  return {
    google_refresh_token:
      typeof row.google_refresh_token === "string" && row.google_refresh_token
        ? row.google_refresh_token
        : null,
    zoom_refresh_token:
      typeof row.zoom_refresh_token === "string" && row.zoom_refresh_token
        ? row.zoom_refresh_token
        : null,
    paystack_customer_code:
      typeof row.paystack_customer_code === "string" && row.paystack_customer_code
        ? row.paystack_customer_code
        : null,
    paystack_subscription_code:
      typeof row.paystack_subscription_code === "string" &&
      row.paystack_subscription_code
        ? row.paystack_subscription_code
        : null,
    paystack_email_token:
      typeof row.paystack_email_token === "string" && row.paystack_email_token
        ? row.paystack_email_token
        : null,
  };
}

function db(client?: SupabaseClient) {
  if (client) return client;
  if (!isServiceRoleConfigured()) {
    throw new Error("Service role is required for profile secrets.");
  }
  return createAdminSupabase();
}

/** Load secrets for one vendor. Prefer the caller's client when it is the owner. */
export async function loadProfileSecrets(
  vendorId: string,
  client?: SupabaseClient,
): Promise<ProfileSecrets> {
  const supabase = db(client);
  const { data, error } = await supabase
    .from("profile_secrets")
    .select(
      "google_refresh_token, zoom_refresh_token, paystack_customer_code, paystack_subscription_code, paystack_email_token",
    )
    .eq("vendor_id", vendorId)
    .maybeSingle();

  if (!error && data) return asSecrets(data as Record<string, unknown>);

  // Pre-migration fallback: secrets may still live on profiles (service role only).
  if (!isServiceRoleConfigured()) return { ...EMPTY };
  const admin = createAdminSupabase();
  const legacy = await admin
    .from("profiles")
    .select(
      "google_refresh_token, zoom_refresh_token, paystack_customer_code, paystack_subscription_code, paystack_email_token",
    )
    .eq("id", vendorId)
    .maybeSingle();
  return asSecrets(legacy.data as Record<string, unknown> | null);
}

export async function patchProfileSecrets(
  vendorId: string,
  patch: Partial<ProfileSecrets>,
  client?: SupabaseClient,
) {
  const supabase = db(client);
  const row = {
    vendor_id: vendorId,
    ...patch,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("profile_secrets").upsert(row, {
    onConflict: "vendor_id",
  });
  if (!error) return { error: null as string | null };

  // Pre-migration fallback for environments that have not run 027 yet.
  if (!isServiceRoleConfigured()) {
    return { error: error.message };
  }
  const admin = createAdminSupabase();
  const { error: legacyError } = await admin
    .from("profiles")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", vendorId);
  return { error: legacyError?.message ?? null };
}

export async function findVendorIdByPaystack(input: {
  customerCode?: string | null;
  subscriptionCode?: string | null;
}) {
  if (!isServiceRoleConfigured()) return null;
  const admin = createAdminSupabase();
  let query = admin.from("profile_secrets").select("vendor_id");
  if (input.subscriptionCode) {
    query = query.eq("paystack_subscription_code", input.subscriptionCode);
  } else if (input.customerCode) {
    query = query.eq("paystack_customer_code", input.customerCode);
  } else {
    return null;
  }
  const { data } = await query.maybeSingle();
  if (data?.vendor_id) return data.vendor_id as string;

  // Legacy profiles columns.
  let legacy = admin.from("profiles").select("id");
  if (input.subscriptionCode) {
    legacy = legacy.eq("paystack_subscription_code", input.subscriptionCode);
  } else if (input.customerCode) {
    legacy = legacy.eq("paystack_customer_code", input.customerCode);
  }
  const { data: row } = await legacy.maybeSingle();
  return (row?.id as string | undefined) ?? null;
}
