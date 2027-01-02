import type { createAdminSupabase } from "@/lib/supabase/admin";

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
  const granted = await admin.rpc("grant_client_package_for_booking", {
    p_booking_id: bookingId,
  });
  if (granted.error) {
    return {
      ok: false as const,
      error: granted.error.message || "Could not grant the client package.",
    };
  }
  if (!granted.data) {
    return { ok: true as const, skipped: true as const };
  }

  const packageId = String(granted.data);
  const { data: pack, error: packError } = await admin
    .from("client_packages")
    .select("id, vendor_id, service_id, customer_email, source_booking_id, status, total_sessions, used_sessions")
    .eq("id", packageId)
    .maybeSingle();
  if (packError || !pack) {
    return {
      ok: false as const,
      error: packError?.message || "Could not grant the client package.",
    };
  }

  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id, vendor_id, service_id, customer_email, client_package_id")
    .eq("id", bookingId)
    .maybeSingle();
  if (bookingError || !booking) {
    return {
      ok: false as const,
      error: bookingError?.message || "Could not grant the client package.",
    };
  }

  const bookingEmail = emailKey(booking.customer_email as string | null);
  const packEmail = emailKey(pack.customer_email as string | null);
  if (
    booking.client_package_id !== packageId ||
    pack.vendor_id !== booking.vendor_id ||
    pack.service_id !== booking.service_id ||
    packEmail !== bookingEmail ||
    (pack.source_booking_id && pack.source_booking_id !== bookingId)
  ) {
    return {
      ok: false as const,
      error: "Client package identity mismatch.",
    };
  }

  return {
    ok: true as const,
    skipped: false as const,
    packageId,
  };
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

export async function findPackageSessionByRequest(
  admin: Admin,
  originBookingId: string,
  idempotencyKey: string,
) {
  const requestKey = idempotencyKey.trim();
  if (!originBookingId || !requestKey) {
    return { ok: true as const, booking: null };
  }

  const { data, error } = await admin
    .from("bookings")
    .select("id, manage_token, status, client_package_id")
    .eq("package_session_origin_id", originBookingId)
    .eq("package_session_request_id", requestKey)
    .maybeSingle();
  if (error) {
    return {
      ok: false as const,
      error: error.message || "Could not book that session.",
    };
  }
  return { ok: true as const, booking: data };
}

export async function bookNextClientPackageSession(
  admin: Admin,
  originBookingId: string,
  startsAt: string,
  endsAt: string,
  idempotencyKey: string,
) {
  const requestKey = idempotencyKey.trim();
  if (!requestKey) {
    return {
      ok: false as const,
      error: "Could not book that session.",
    };
  }

  const booked = await admin.rpc("book_next_client_package_session", {
    p_origin_booking_id: originBookingId,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_idempotency_key: requestKey,
  });
  if (booked.error) {
    return {
      ok: false as const,
      error: booked.error.message || "Could not book that session.",
    };
  }

  const row = Array.isArray(booked.data) ? booked.data[0] : booked.data;
  if (!row || typeof row !== "object") {
    return {
      ok: false as const,
      error: "Could not book that session.",
    };
  }

  const booking = row as {
    id?: string;
    manage_token?: string | null;
    status?: string;
    client_package_id?: string | null;
    vendor_id?: string;
    service_id?: string | null;
    customer_email?: string | null;
  };
  if (
    !booking.id ||
    booking.status !== "confirmed" ||
    !booking.client_package_id
  ) {
    return {
      ok: false as const,
      error: "Could not book that session.",
    };
  }

  return {
    ok: true as const,
    bookingId: booking.id,
    packageId: booking.client_package_id,
    manageToken: booking.manage_token ?? null,
    vendorId: booking.vendor_id ?? null,
    serviceId: booking.service_id ?? null,
    customerEmail: booking.customer_email ?? null,
  };
}

export async function confirmManualBookingPayment(
  admin: Admin,
  bookingId: string,
) {
  const confirmed = await admin.rpc("confirm_manual_booking_payment", {
    p_booking_id: bookingId,
  });
  if (confirmed.error || !confirmed.data) {
    return {
      ok: false as const,
      error:
        confirmed.error?.message || "Could not record the manual payment.",
    };
  }
  return {
    ok: true as const,
    confirmedAt: String(confirmed.data),
  };
}

export async function reserveClientPackageForBooking(
  admin: Admin,
  bookingId: string,
) {
  const reserved = await admin.rpc("reserve_client_package_for_booking", {
    p_booking_id: bookingId,
  });
  if (reserved.error) {
    return {
      ok: false as const,
      error: reserved.error.message || "Could not reserve the client package.",
    };
  }
  if (!reserved.data) {
    return {
      ok: false as const,
      error: "Could not reserve the client package.",
    };
  }

  const packageId = String(reserved.data);
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id, vendor_id, service_id, customer_email, client_package_id, status")
    .eq("id", bookingId)
    .maybeSingle();
  if (bookingError || !booking) {
    return {
      ok: false as const,
      error: bookingError?.message || "Could not reserve the client package.",
    };
  }

  const { data: pack, error: packError } = await admin
    .from("client_packages")
    .select("id, vendor_id, service_id, customer_email, status")
    .eq("id", packageId)
    .maybeSingle();
  if (packError || !pack) {
    return {
      ok: false as const,
      error: packError?.message || "Could not reserve the client package.",
    };
  }

  if (
    booking.client_package_id !== packageId ||
    booking.status !== "confirmed" ||
    pack.vendor_id !== booking.vendor_id ||
    pack.service_id !== booking.service_id ||
    emailKey(pack.customer_email as string | null) !==
      emailKey(booking.customer_email as string | null)
  ) {
    return {
      ok: false as const,
      error: "Client package identity mismatch.",
    };
  }

  return { ok: true as const, packageId };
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
    const granted = await grantOnPaidBooking(admin, booking.id);
    if (granted.ok && granted.packageId) {
      booking.client_package_id = granted.packageId;
    }
  }

  const packId = booking.client_package_id as string | null | undefined;
  if (!packId) return null;

  const { data: pack } = await admin
    .from("client_packages")
    .select("id, vendor_id, service_id, customer_email")
    .eq("id", packId)
    .maybeSingle();
  if (
    !pack ||
    pack.vendor_id !== booking.vendor_id ||
    pack.service_id !== booking.service_id ||
    emailKey(pack.customer_email as string | null) !==
      emailKey(booking.customer_email)
  ) {
    return null;
  }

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
