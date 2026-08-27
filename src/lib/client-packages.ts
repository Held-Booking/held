import type { createAdminSupabase } from "@/lib/supabase/admin";
import { planHasGrowth } from "@/lib/plan";

type Admin = ReturnType<typeof createAdminSupabase>;

export type PackageBalance = {
  id: string;
  serviceId: string;
  packageName: string;
  total: number;
  used: number;
  reserved: number;
  remaining: number;
  status?: string;
  email?: string;
  name?: string;
  phone?: string;
};

function emailKey(raw: string | null | undefined) {
  return (raw ?? "").trim().toLowerCase();
}

export function remainingSessions(input: {
  total: number;
  used: number;
  reserved: number;
}) {
  return Math.max(0, input.total - input.used - input.reserved);
}

export function nearComplete(remaining: number, total: number) {
  return total >= 2 && remaining === 1;
}

export async function countReservedSessions(
  admin: Admin,
  clientPackageId: string,
) {
  const { count } = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("client_package_id", clientPackageId)
    .eq("status", "confirmed");
  return count ?? 0;
}

export async function loadPackageBalance(
  admin: Admin,
  clientPackageId: string,
): Promise<PackageBalance | null> {
  const selects = [
    "id, service_id, total_sessions, used_sessions, status, customer_email, customer_name, customer_phone",
    "id, service_id, total_sessions, used_sessions, status",
  ];
  let pack: Record<string, unknown> | null = null;
  for (const select of selects) {
    const result = await admin
      .from("client_packages")
      .select(select)
      .eq("id", clientPackageId)
      .maybeSingle();
    if (!result.error) {
      pack = (result.data as Record<string, unknown> | null) ?? null;
      break;
    }
  }
  if (!pack) return null;

  const { data: service } = await admin
    .from("services")
    .select("name")
    .eq("id", pack.service_id)
    .maybeSingle();

  const reserved = await countReservedSessions(admin, pack.id as string);
  const total = pack.total_sessions as number;
  const used = pack.used_sessions as number;
  return {
    id: pack.id as string,
    serviceId: pack.service_id as string,
    packageName: (service?.name as string) || "Package",
    total,
    used,
    reserved,
    remaining: remainingSessions({ total, used, reserved }),
    status: (pack.status as string) || "active",
    email: ((pack.customer_email as string | undefined) ?? "") || "",
    name: ((pack.customer_name as string | undefined) ?? "") || "",
    phone: ((pack.customer_phone as string | undefined) ?? "") || "",
  };
}

export async function grantOnPaidBooking(admin: Admin, bookingId: string) {
  const selects = [
    "id, vendor_id, service_id, customer_email, customer_name, customer_phone, client_package_id, series_id, status",
    "id, vendor_id, service_id, customer_email, customer_name, customer_phone, client_package_id, status",
  ];
  let booking: Record<string, unknown> | null = null;
  for (const select of selects) {
    const result = await admin
      .from("bookings")
      .select(select)
      .eq("id", bookingId)
      .maybeSingle();
    if (!result.error) {
      booking = result.data as Record<string, unknown> | null;
      break;
    }
  }
  if (!booking?.service_id || booking.status !== "confirmed") return;
  if (booking.client_package_id) return;
  if (booking.series_id) return;

  const vendorSelects = [
    "plan_status, plan_expires_at, plan_tier",
    "plan_status, plan_expires_at",
    "plan_expires_at",
  ];
  let vendor: Record<string, unknown> | null = null;
  for (const select of vendorSelects) {
    const result = await admin
      .from("profiles")
      .select(select)
      .eq("id", booking.vendor_id)
      .maybeSingle();
    if (result.error) continue;
    vendor = (result.data as Record<string, unknown> | null) ?? null;
    break;
  }
  if (!planHasGrowth(vendor)) return;

  const email = emailKey(booking.customer_email as string | null);
  if (!email) return;

  const { data: service } = await admin
    .from("services")
    .select("id, session_count")
    .eq("id", booking.service_id)
    .maybeSingle();
  const sessions = Number(service?.session_count ?? 1);
  if (!service || sessions < 2) return;

  const { data: pack, error: packError } = await admin
    .from("client_packages")
    .insert({
      vendor_id: booking.vendor_id,
      service_id: booking.service_id,
      customer_email: email,
      customer_name: booking.customer_name,
      customer_phone: booking.customer_phone,
      total_sessions: sessions,
      used_sessions: 0,
      status: "active",
    })
    .select("id")
    .single();
  if (packError || !pack) return;

  await admin
    .from("bookings")
    .update({ client_package_id: pack.id })
    .eq("id", bookingId);
}

export async function markSessionUsed(admin: Admin, bookingId: string) {
  const { data: booking } = await admin
    .from("bookings")
    .select("id, client_package_id")
    .eq("id", bookingId)
    .maybeSingle();
  const packId = booking?.client_package_id as string | null;
  if (!packId) return;

  const { data: pack } = await admin
    .from("client_packages")
    .select("id, used_sessions, total_sessions")
    .eq("id", packId)
    .maybeSingle();
  if (!pack) return;

  const used = Math.min(
    (pack.total_sessions as number),
    (pack.used_sessions as number) + 1,
  );
  const status = used >= (pack.total_sessions as number) ? "completed" : "active";
  await admin
    .from("client_packages")
    .update({ used_sessions: used, status })
    .eq("id", packId);
}

export async function balanceForBooking(
  admin: Admin,
  booking: {
    id: string;
    vendor_id: string;
    service_id: string | null;
    customer_email: string | null;
    client_package_id?: string | null;
    status: string;
  },
) {
  if (booking.status === "confirmed" && !booking.client_package_id) {
    await grantOnPaidBooking(admin, booking.id);
  }

  let packId = booking.client_package_id as string | null | undefined;
  if (!packId && booking.service_id) {
    const email = emailKey(booking.customer_email);
    if (email) {
      const { data: packs } = await admin
        .from("client_packages")
        .select("id")
        .eq("vendor_id", booking.vendor_id)
        .eq("service_id", booking.service_id)
        .eq("customer_email", email)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1);
      packId = packs?.[0]?.id as string | undefined;
      if (packId && !booking.client_package_id) {
        await admin
          .from("bookings")
          .update({ client_package_id: packId })
          .eq("id", booking.id)
          .is("client_package_id", null);
      }
    }
  }
  if (!packId) return null;
  return loadPackageBalance(admin, packId);
}

export async function balancesForEmail(
  admin: Admin,
  vendorId: string,
  email: string,
) {
  const key = emailKey(email);
  if (!key) return [];
  const { data } = await admin
    .from("client_packages")
    .select("id")
    .eq("vendor_id", vendorId)
    .eq("customer_email", key)
    .eq("status", "active");
  const rows: PackageBalance[] = [];
  for (const row of data ?? []) {
    const balance = await loadPackageBalance(admin, row.id as string);
    if (balance) rows.push(balance);
  }
  return rows;
}
