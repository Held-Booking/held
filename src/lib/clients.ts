import type { SupabaseClient } from "@supabase/supabase-js";

/** Upsert CRM-lite client row after a paid or completed visit. Safe no-op if table missing. */
export async function upsertClientFromBooking(
  admin: SupabaseClient,
  input: {
    vendorId: string;
    email: string;
    name: string;
    phone?: string | null;
    serviceId?: string | null;
    bookingId?: string | null;
    lastVisitAt?: string | null;
  },
) {
  const email = input.email.trim().toLowerCase();
  if (!email.includes("@")) return;

  const row = {
    vendor_id: input.vendorId,
    email,
    name: input.name.trim() || email,
    phone: input.phone?.trim() || null,
    preferred_service_id: input.serviceId || null,
    last_booking_id: input.bookingId || null,
    last_visit_at: input.lastVisitAt || null,
    updated_at: new Date().toISOString(),
  };

  const { error } = await admin.from("clients").upsert(row, {
    onConflict: "vendor_id,email",
  });
  if (error && !/clients|schema|column/i.test(error.message)) {
    // Ignore missing-table during rollout; other errors stay quiet to avoid blocking fulfill.
  }
}

export type ClientRow = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  preferredServiceId: string | null;
  preferredServiceName: string | null;
  notes: string;
  lastVisitAt: string | null;
  balanceOwedCents: number;
  bookingCount: number;
};
