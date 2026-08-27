import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { nearComplete, remainingSessions } from "@/lib/client-packages";
import { cookieDomainForApp } from "@/lib/origin";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { formatWhen } from "@/lib/when";

export const PORTAL_COOKIE = "held_portal";
export const PORTAL_MAX_AGE = 60 * 60 * 24 * 7;
export const PORTAL_TOKEN_RE = /^[a-f0-9]{64}$/;

export type PortalBooking = {
  id: string;
  slug: string;
  vendor: string;
  packageName: string;
  when: string;
  startsAt: string;
  status: string;
  manageHref: string | null;
  bookHref: string;
  remaining: number | null;
  meetingUrl: string | null;
  seriesIndex: number | null;
  seriesCount: number | null;
};

export type PortalPack = {
  id: string;
  slug: string;
  vendor: string;
  packageName: string;
  used: number;
  total: number;
  remaining: number;
  last: boolean;
  bookHref: string;
  manageHref: string | null;
};

function emailKey(raw: string) {
  return raw.trim().toLowerCase();
}

function escapeIlike(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function hashPortalToken(raw: string) {
  return createHash("sha256").update(raw).digest("hex");
}

export function newPortalToken() {
  return randomBytes(32).toString("hex");
}

export function portalCookieOptions(secure: boolean) {
  const domain = cookieDomainForApp();
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: PORTAL_MAX_AGE,
    ...(domain ? { domain } : {}),
  };
}

function adminOrNull() {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) return null;
  try {
    return createAdminSupabase();
  } catch {
    return null;
  }
}

export async function emailHasBookings(email: string) {
  const admin = adminOrNull();
  const key = emailKey(email);
  if (!admin || !key) return false;
  const { count, error } = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .ilike("customer_email", escapeIlike(key));
  if (error) return false;
  return (count ?? 0) > 0;
}

export async function createPortalToken(email: string) {
  const admin = adminOrNull();
  const key = emailKey(email);
  if (!admin || !key) return null;
  const token = newPortalToken();
  const { error } = await admin.from("client_sessions").insert({
    email: key,
    token_hash: hashPortalToken(token),
    expires_at: new Date(Date.now() + PORTAL_MAX_AGE * 1000).toISOString(),
  });
  if (error) return null;
  return token;
}

export async function recentlySentPortal(email: string) {
  const admin = adminOrNull();
  const key = emailKey(email);
  if (!admin || !key) return false;
  const since = new Date(Date.now() - 90 * 1000).toISOString();
  const { data, error } = await admin
    .from("client_sessions")
    .select("id")
    .eq("email", key)
    .gte("created_at", since)
    .limit(1);
  if (error) return false;
  return (data ?? []).length > 0;
}

export async function emailForPortalToken(raw: string) {
  const admin = adminOrNull();
  if (!admin || !PORTAL_TOKEN_RE.test(raw)) return null;
  const { data, error } = await admin
    .from("client_sessions")
    .select("email, expires_at")
    .eq("token_hash", hashPortalToken(raw))
    .maybeSingle();
  if (error || !data) return null;
  if (new Date(data.expires_at as string).getTime() <= Date.now()) return null;
  return emailKey(data.email as string);
}

export async function portalEmailFromCookie() {
  const jar = await cookies();
  const raw = jar.get(PORTAL_COOKIE)?.value ?? "";
  return emailForPortalToken(raw);
}

export async function loadPortalBookings(email: string): Promise<PortalBooking[]> {
  const admin = adminOrNull();
  const key = emailKey(email);
  if (!admin || !key) return [];

  const selects = [
    "id, vendor_id, status, starts_at, manage_token, client_package_id, meeting_url, series_id, series_index, services(name)",
    "id, vendor_id, status, starts_at, manage_token, client_package_id, meeting_url, services(name)",
    "id, vendor_id, status, starts_at, manage_token, client_package_id, services(name)",
    "id, vendor_id, status, starts_at, manage_token, services(name)",
    "id, vendor_id, status, starts_at, services(name)",
  ];
  let rows: Array<Record<string, unknown>> = [];
  for (const select of selects) {
    const result = await admin
      .from("bookings")
      .select(select)
      .ilike("customer_email", escapeIlike(key))
      .order("starts_at", { ascending: true });
    if (!result.error) {
      rows = (result.data ?? []) as unknown as Array<Record<string, unknown>>;
      break;
    }
  }

  const vendorIds = [
    ...new Set(rows.map((row) => row.vendor_id as string).filter(Boolean)),
  ];
  const studios = new Map<
    string,
    { slug: string; name: string; timezone: string }
  >();
  if (vendorIds.length) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, slug, display_name, timezone")
      .in("id", vendorIds);
    for (const row of profiles ?? []) {
      studios.set(row.id as string, {
        slug: (row.slug as string) || "",
        name: (row.display_name as string) || "Held",
        timezone: (row.timezone as string) || "UTC",
      });
    }
  }

  const packIds = [
    ...new Set(
      rows
        .map((row) => (row.client_package_id as string | null | undefined) ?? "")
        .filter(Boolean),
    ),
  ];
  const leftByPack = new Map<string, number>();
  if (packIds.length) {
    const { data: packs } = await admin
      .from("client_packages")
      .select("id, total_sessions, used_sessions")
      .in("id", packIds);
    const reserved = new Map<string, number>();
    for (const row of rows) {
      const packId = row.client_package_id as string | null | undefined;
      if (packId && row.status === "confirmed") {
        reserved.set(packId, (reserved.get(packId) ?? 0) + 1);
      }
    }
    for (const pack of packs ?? []) {
      leftByPack.set(
        pack.id as string,
        remainingSessions({
          total: pack.total_sessions as number,
          used: pack.used_sessions as number,
          reserved: reserved.get(pack.id as string) ?? 0,
        }),
      );
    }
  }

  return rows
    .map((row) => {
      const studio = studios.get(row.vendor_id as string);
      if (!studio?.slug) return null;
      const service = row.services as
        | { name?: string }
        | { name?: string }[]
        | null;
      const packageName = Array.isArray(service)
        ? service[0]?.name
        : service?.name;
      const token = (row.manage_token as string | null | undefined) ?? null;
      const packId = (row.client_package_id as string | null | undefined) ?? null;
      return {
        id: row.id as string,
        slug: studio.slug,
        vendor: studio.name,
        packageName: packageName ?? "Package",
        when: formatWhen(row.starts_at as string, studio.timezone),
        startsAt: row.starts_at as string,
        status: row.status as string,
        manageHref: token ? `/book/${studio.slug}/manage/${token}` : null,
        bookHref: `/book/${studio.slug}`,
        remaining: packId && leftByPack.has(packId) ? leftByPack.get(packId)! : null,
        meetingUrl: ((row.meeting_url as string | null | undefined) ?? null) || null,
        seriesIndex: ((row.series_index as number | null | undefined) ?? null),
        seriesCount: (() => {
          const seriesId = (row.series_id as string | null | undefined) ?? null;
          if (!seriesId) return null;
          return rows.filter((item) => item.series_id === seriesId).length;
        })(),
      } satisfies PortalBooking;
    })
    .filter((row): row is PortalBooking => Boolean(row));
}

export async function loadPortalPacks(email: string): Promise<PortalPack[]> {
  const admin = adminOrNull();
  const key = emailKey(email);
  if (!admin || !key) return [];

  const selects = [
    "id, vendor_id, service_id, total_sessions, used_sessions, status",
  ];
  let packs: Array<Record<string, unknown>> = [];
  for (const select of selects) {
    const result = await admin
      .from("client_packages")
      .select(select)
      .ilike("customer_email", escapeIlike(key));
    if (!result.error) {
      packs = (result.data ?? []) as unknown as Array<Record<string, unknown>>;
      break;
    }
  }
  packs = packs.filter((pack) => Number(pack.total_sessions ?? 0) >= 2);
  if (packs.length === 0) return [];

  const packIds = packs.map((pack) => pack.id as string);
  const vendorIds = [
    ...new Set(packs.map((pack) => pack.vendor_id as string).filter(Boolean)),
  ];
  const serviceIds = [
    ...new Set(packs.map((pack) => pack.service_id as string).filter(Boolean)),
  ];

  const studios = new Map<string, { slug: string; name: string }>();
  if (vendorIds.length) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, slug, display_name")
      .in("id", vendorIds);
    for (const row of profiles ?? []) {
      studios.set(row.id as string, {
        slug: (row.slug as string) || "",
        name: (row.display_name as string) || "Held",
      });
    }
  }

  const names = new Map<string, string>();
  if (serviceIds.length) {
    const { data: services } = await admin
      .from("services")
      .select("id, name")
      .in("id", serviceIds);
    for (const row of services ?? []) {
      names.set(row.id as string, (row.name as string) || "Package");
    }
  }

  const reserved = new Map<string, number>();
  const manageByPack = new Map<string, string>();
  const bookingSelects = [
    "id, client_package_id, status, manage_token, starts_at",
    "id, client_package_id, status, starts_at",
  ];
  let held: Array<Record<string, unknown>> = [];
  for (const select of bookingSelects) {
    const result = await admin
      .from("bookings")
      .select(select)
      .in("client_package_id", packIds)
      .eq("status", "confirmed")
      .order("starts_at", { ascending: false });
    if (!result.error) {
      held = (result.data ?? []) as unknown as Array<Record<string, unknown>>;
      break;
    }
  }
  for (const row of held) {
    const packId = row.client_package_id as string;
    reserved.set(packId, (reserved.get(packId) ?? 0) + 1);
    const token = (row.manage_token as string | null | undefined) || "";
    if (token && !manageByPack.has(packId)) manageByPack.set(packId, token);
  }

  return packs
    .map((pack) => {
      const studio = studios.get(pack.vendor_id as string);
      if (!studio?.slug) return null;
      const total = pack.total_sessions as number;
      const used = pack.used_sessions as number;
      const remaining = remainingSessions({
        total,
        used,
        reserved: reserved.get(pack.id as string) ?? 0,
      });
      const token = manageByPack.get(pack.id as string) ?? null;
      return {
        id: pack.id as string,
        slug: studio.slug,
        vendor: studio.name,
        packageName: names.get(pack.service_id as string) ?? "Package",
        used,
        total,
        remaining,
        last: nearComplete(remaining, total),
        bookHref: `/book/${studio.slug}`,
        manageHref: token ? `/book/${studio.slug}/manage/${token}` : null,
      } satisfies PortalPack;
    })
    .filter((row): row is PortalPack => Boolean(row))
    .sort((a, b) => Number(b.last) - Number(a.last) || b.remaining - a.remaining);
}
