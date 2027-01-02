import { createAdminSupabase } from "@/lib/supabase/admin";
import { securityLog } from "@/lib/security/log";

/** Cancel pending bookings whose hold window has ended. */
export async function expireStaleHolds() {
  const admin = createAdminSupabase();
  const { data, error } = await admin.rpc("expire_stale_holds");
  if (error) {
    // Fallback if migration 028 is not applied yet.
    const cutoff = new Date().toISOString();
    const { data: rows, error: listError } = await admin
      .from("bookings")
      .select("id, hold_until, created_at")
      .eq("status", "pending")
      .limit(500);
    if (listError) {
      securityLog("hold_sweep_fail", { message: listError.message }, "error");
      return { expired: 0, error: listError.message };
    }
    let expired = 0;
    for (const row of rows ?? []) {
      const until =
        (row.hold_until as string | null) ||
        new Date(
          new Date(row.created_at as string).getTime() + 45 * 60 * 1000,
        ).toISOString();
      if (until > cutoff) continue;
      const { error: upd } = await admin
        .from("bookings")
        .update({ status: "cancelled", cancellation_reason: "hold_expired" })
        .eq("id", row.id)
        .eq("status", "pending");
      if (!upd) expired += 1;
    }
    return { expired };
  }
  return { expired: Number(data ?? 0) };
}
