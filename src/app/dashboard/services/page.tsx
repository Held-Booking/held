import type { Metadata } from "next";
import { CategoryEditor } from "@/components/dashboard/CategoryEditor";
import { PackageDraft } from "@/components/dashboard/PackageDraft";
import { PackageEditor } from "@/components/dashboard/PackageEditor";
import { parseIntakeFields } from "@/lib/intake";
import { parseListingKind } from "@/lib/listing-kind";
import { parseMeetingKind } from "@/lib/meeting-kind";
import { planHasGrowth } from "@/lib/plan";
import { proTerms } from "@/lib/terms";
import {
  isRepeating,
  parseRepeatCount,
  parseRepeatKind,
} from "@/lib/series-kind";
import { requireVendor } from "@/lib/supabase/vendor";

export const metadata: Metadata = { title: "Packages" };
export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  const { supabase, user, profile } = await requireVendor();
  const selects = [
    "id, name, duration_min, price_cents, deposit_percent, deposit_short_lead_percent, short_lead_days, deposit_returning_percent, deposit_peak_percent, note, location, session_count, category_id, listing_kind, intake_fields, meeting_kind, repeat_kind, repeat_count",
    "id, name, duration_min, price_cents, deposit_percent, deposit_short_lead_percent, short_lead_days, deposit_returning_percent, deposit_peak_percent, note, location, session_count, category_id, intake_fields, meeting_kind, repeat_kind, repeat_count",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count, category_id, intake_fields, meeting_kind, repeat_kind, repeat_count",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count, category_id, intake_fields, meeting_kind",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count, category_id, intake_fields",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count, category_id",
    "id, name, duration_min, price_cents, deposit_percent, note, location, session_count",
    "id, name, duration_min, price_cents, deposit_percent, note, location",
  ];
  let data: Array<Record<string, unknown>> | null = null;
  for (const select of selects) {
    const result = await supabase
      .from("services")
      .select(select)
      .eq("vendor_id", user.id)
      .order("created_at", { ascending: true });
    if (!result.error) {
      data = (result.data ?? []) as unknown as Array<Record<string, unknown>>;
      break;
    }
  }

  const { data: categoryRows } = await supabase
    .from("service_categories")
    .select("id, name, icon")
    .eq("vendor_id", user.id)
    .order("sort_order", { ascending: true });

  const categories = (categoryRows ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    icon: (row.icon as string) || "",
  }));

  const initial = (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    durationMin: row.duration_min as number,
    price: (row.price_cents as number) / 100,
    depositPercent: row.deposit_percent as number,
    depositShortLeadPercent:
      row.deposit_short_lead_percent == null
        ? null
        : Number(row.deposit_short_lead_percent) || null,
    shortLeadDays:
      row.short_lead_days == null ? null : Number(row.short_lead_days) || null,
    depositReturningPercent:
      row.deposit_returning_percent == null
        ? null
        : Number(row.deposit_returning_percent) || null,
    depositPeakPercent:
      row.deposit_peak_percent == null
        ? null
        : Number(row.deposit_peak_percent) || null,
    note: (row.note as string) || "",
    location: (row.location as string) || "",
    sessionCount: Math.max(
      1,
      Number((row.session_count as number | null | undefined) ?? 1) || 1,
    ),
    categoryId: (row.category_id as string | null | undefined) ?? null,
    listingKind: parseListingKind(row.listing_kind),
    intake: parseIntakeFields(row.intake_fields),
    meetingKind: parseMeetingKind(row.meeting_kind),
    repeatKind: parseRepeatKind(row.repeat_kind),
    repeatCount: (() => {
      const count = parseRepeatCount(row.repeat_count);
      const kind = parseRepeatKind(row.repeat_kind);
      return isRepeating(kind, count) ? count : 1;
    })(),
  }));

  const terms = proTerms(profile.booking_terms);

  return (
    <>
      <PackageEditor
        initial={initial}
        categories={categories}
        currency={(profile.currency as string) || "NGN"}
        googleOn={Boolean(profile.google_refresh_token)}
        zoomOn={Boolean(profile.zoom_refresh_token)}
        growth={planHasGrowth(profile)}
        terms={terms}
      />
      <CategoryEditor initial={categories} />
      <PackageDraft
        currency={(profile.currency as string) || "NGN"}
        bio={profile.bio}
      />
    </>
  );
}
