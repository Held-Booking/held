import { createHash, randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";

export const RECOVERY_CODE_COUNT = 10;

type Factor = { id: string; status?: string };

function totpList(data: unknown): Factor[] {
  if (!data || typeof data !== "object") return [];
  const row = data as { totp?: Factor[]; all?: Factor[] };
  const listed = [...(row.totp ?? []), ...(row.all ?? [])];
  const seen = new Set<string>();
  return listed.filter((item) => {
    if (!item?.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function normalizeRecoveryCode(raw: string) {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function hashRecoveryCode(userId: string, raw: string) {
  return createHash("sha256")
    .update(`${userId}:${normalizeRecoveryCode(raw)}`)
    .digest("hex");
}

export function generateRecoveryCodes() {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const codes: string[] = [];
  while (codes.length < RECOVERY_CODE_COUNT) {
    let body = "";
    const bytes = randomBytes(8);
    for (let i = 0; i < 8; i += 1) {
      body += alphabet[bytes[i]! % alphabet.length];
    }
    const code = `${body.slice(0, 4)}-${body.slice(4)}`;
    if (!codes.includes(code)) codes.push(code);
  }
  return codes;
}

export async function sessionNeedsMfa(supabase: SupabaseClient) {
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!error && data) {
      return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
    }
  } catch {
    // Fall through and decide from the enrolled factors.
  }

  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) return true;
  return totpList(data).some((item) => item.status === "verified");
}

export async function verifiedTotpFactor(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) return null;
  return totpList(data).find((item) => item.status === "verified") ?? null;
}

export async function requireAal2(supabase: SupabaseClient) {
  const factor = await verifiedTotpFactor(supabase);
  if (!factor) return null;
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.currentLevel === "aal2") return null;
  return { error: "Enter the code from your authenticator first." };
}

export async function dropUnverifiedFactors(supabase: SupabaseClient) {
  const { data } = await supabase.auth.mfa.listFactors();
  for (const factor of totpList(data)) {
    if (factor.status === "verified") continue;
    await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
}

export async function replaceRecoveryCodes(userId: string, codes: string[]) {
  if (!isServiceRoleConfigured()) return false;
  const admin = createAdminSupabase();
  await admin.from("mfa_recovery_codes").delete().eq("user_id", userId);
  const rows = codes.map((code) => ({
    user_id: userId,
    code_hash: hashRecoveryCode(userId, code),
  }));
  const { error } = await admin.from("mfa_recovery_codes").insert(rows);
  return !error;
}

export async function takeRecoveryCode(userId: string, raw: string) {
  if (!isServiceRoleConfigured()) return false;
  const admin = createAdminSupabase();
  const hash = hashRecoveryCode(userId, raw);
  const { data } = await admin
    .from("mfa_recovery_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("code_hash", hash)
    .is("used_at", null)
    .select("id")
    .maybeSingle();
  return Boolean(data?.id);
}

export async function clearRecoveryCodes(userId: string) {
  if (!isServiceRoleConfigured()) return;
  const admin = createAdminSupabase();
  await admin.from("mfa_recovery_codes").delete().eq("user_id", userId);
}

type AdminMfa = {
  mfa?: {
    listFactors: (args: {
      userId: string;
    }) => Promise<{ data: { factors?: Factor[] } | Factor[] | null; error: { message: string } | null }>;
    deleteFactor: (args: {
      id: string;
      userId: string;
    }) => Promise<{ error: { message: string } | null }>;
  };
};

export async function adminDeleteTotpFactors(userId: string) {
  if (!isServiceRoleConfigured()) return false;
  const admin = createAdminSupabase();
  const api = admin.auth.admin as unknown as AdminMfa;

  async function remainingViaApi() {
    if (!api.mfa) return null;
    const listed = await api.mfa.listFactors({ userId });
    if (listed.error) return null;
    const factors = Array.isArray(listed.data)
      ? listed.data
      : (listed.data?.factors ?? []);
    return factors;
  }

  if (api.mfa) {
    const factors = await remainingViaApi();
    if (factors) {
      for (const factor of factors) {
        const deleted = await api.mfa.deleteFactor({ id: factor.id, userId });
        if (deleted.error) return false;
      }
      const left = await remainingViaApi();
      if (left && left.length > 0) return false;
      return true;
    }
  }

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!base || !key) return false;
  const headers = {
    Authorization: `Bearer ${key}`,
    apikey: key,
  };
  const listed = await fetch(`${base}/auth/v1/admin/users/${userId}/factors`, {
    headers,
    cache: "no-store",
  });
  if (!listed.ok) return false;
  const body = (await listed.json()) as { factors?: Factor[] } | Factor[];
  const factors = Array.isArray(body) ? body : (body.factors ?? []);
  for (const factor of factors) {
    const res = await fetch(
      `${base}/auth/v1/admin/users/${userId}/factors/${factor.id}`,
      {
        method: "DELETE",
        headers,
      },
    );
    if (!res.ok) return false;
  }
  const verify = await fetch(`${base}/auth/v1/admin/users/${userId}/factors`, {
    headers,
    cache: "no-store",
  });
  if (!verify.ok) return false;
  const verifyBody = (await verify.json()) as { factors?: Factor[] } | Factor[];
  const left = Array.isArray(verifyBody) ? verifyBody : (verifyBody.factors ?? []);
  return left.length === 0;
}
