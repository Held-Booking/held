"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { patchProfileSecrets } from "@/lib/profile-secrets";
import { dbErrorMessage } from "@/lib/supabase/errors";
import { requireVendor } from "@/lib/supabase/vendor";
import {
  COUNTRIES,
  countryMeta,
  CURRENCIES,
  NO_PAYOUT_MESSAGE,
  PAYSTACK_COUNTRIES,
} from "@/lib/gateways";
import {
  disablePaystackSubscription,
  heldPlanCodes,
  initializeHeldPlan,
  resolvePaystackAccount,
  upsertPaystackSubaccount,
} from "@/lib/paystack";
import { draftPackages, type DraftPackage } from "@/lib/package-draft";
import {
  bookingWindowBlocked,
  effectiveBuffer,
  parseSchedulingRules,
  slotListOptions,
} from "@/lib/scheduling-rules";
import { parseBookingTerms } from "@/lib/terms";
import { isPlanInterval, isPlanTier, planAmountCents, planHasGrowth, heldPlatformFeePercent } from "@/lib/plan";
import { applyHeldFeeToSubaccount } from "@/lib/held-fee";
import { publicAppUrl } from "@/lib/origin";
import { reviewTableMissing } from "@/lib/reviews";
import { REVIEW_BODY_MAX, REVIEW_BODY_MIN } from "@/lib/review-public";
import {
  ABOUT_MAX,
  ATTRIBUTION_MAX,
  CANCEL_POLICY_MAX,
  EXPECT_MAX,
  FAQ_A_MAX,
  FAQ_Q_MAX,
  HERO_LINE_MAX,
  MAX_FAQS,
  MAX_QUOTES,
  QUOTE_DETAIL_MAX,
  QUOTE_MAX,
} from "@/lib/storefront";
import { intakeFieldsFromForm } from "@/lib/intake";
import { parseListingKind } from "@/lib/listing-kind";
import { parseMeetingKind } from "@/lib/meeting-kind";
import { timeToMinutes } from "@/lib/schedule";
import {
  isRepeating,
  parseRepeatCount,
  parseRepeatKind,
  REPEAT_COUNT_MAX,
  REPEAT_COUNT_MIN,
} from "@/lib/series-kind";
import { addCalendarDays, instantFromZoned } from "@/lib/timezone";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { notifyAccountChange } from "@/lib/account-mail";
import { requireAal2 } from "@/lib/mfa";
import { phoneDigits } from "@/lib/phone";

function refresh(slug: string) {
  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/services");
  revalidatePath("/dashboard/availability");
  revalidatePath("/dashboard/bookings");
  revalidatePath("/dashboard/clients");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/storefront");
  revalidatePath(`/book/${slug}`);
}

function optionalPercent(raw: FormDataEntryValue | null) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return { error: "Deposit overrides must be numbers." as const };
  if (value < 1 || value > 100) {
    return { error: "Deposit overrides must be between 1 and 100." as const };
  }
  return Math.round(value);
}

function optionalDays(raw: FormDataEntryValue | null) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1 || value > 30) {
    return { error: "Short-lead days must be between 1 and 30." as const };
  }
  return value;
}

function packageFields(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const durationMin = Number(formData.get("durationMin"));
  const price = Number(formData.get("price"));
  const depositPercent = Number(formData.get("depositPercent"));
  const shortLead = optionalPercent(formData.get("depositShortLeadPercent"));
  if (shortLead && typeof shortLead === "object" && "error" in shortLead) {
    return { error: shortLead.error };
  }
  const shortLeadDays = optionalDays(formData.get("shortLeadDays"));
  if (shortLeadDays && typeof shortLeadDays === "object" && "error" in shortLeadDays) {
    return { error: shortLeadDays.error };
  }
  const returning = optionalPercent(formData.get("depositReturningPercent"));
  if (returning && typeof returning === "object" && "error" in returning) {
    return { error: returning.error };
  }
  const peak = optionalPercent(formData.get("depositPeakPercent"));
  if (peak && typeof peak === "object" && "error" in peak) {
    return { error: peak.error };
  }
  const note = String(formData.get("note") ?? "").trim();
  const location = String(formData.get("location") ?? "").trim();
  const meetingKind = String(formData.get("virtual") ?? "") === "1"
    ? parseMeetingKind(formData.get("meetingKind"))
    : null;
  const repeating = String(formData.get("repeating") ?? "") === "1";
  const repeatKind = repeating ? parseRepeatKind(formData.get("repeatKind")) : null;
  const repeatCount = repeating ? parseRepeatCount(formData.get("repeatCount")) : 1;
  const sessionCount = repeating ? 1 : Number(formData.get("sessionCount") ?? 1);
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const listingKind = parseListingKind(formData.get("listingKind"));
  const currency = String(formData.get("currency") ?? "").trim().toUpperCase();
  const intake = intakeFieldsFromForm(
    String(formData.get("intakeFields") ?? ""),
  );
  if (intake.error) return { error: intake.error };

  if (name.length < 2) return { error: "Name the package." };
  if (!durationMin || durationMin < 5 || durationMin > 24 * 60) {
    return { error: "Duration must be between 5 minutes and 24 hours." };
  }
  if (Number.isNaN(price) || price < 0 || price > 10_000_000) {
    return { error: "Add a price. Use 0 if the slot is free." };
  }
  if (depositPercent < 1 || depositPercent > 100) {
    return { error: "Deposit must be between 1 and 100." };
  }
  if (note.length > 280) return { error: "Keep the note under 280 characters." };
  if (location.length > 120) return { error: "Keep the place under 120 characters." };
  if (String(formData.get("virtual") ?? "") === "1" && !meetingKind) {
    return { error: "Pick Google Meet or Zoom." };
  }
  if (repeating && !repeatKind) {
    return { error: "Pick how often this repeats." };
  }
  if (
    repeating &&
    (repeatCount < REPEAT_COUNT_MIN || repeatCount > REPEAT_COUNT_MAX)
  ) {
    return { error: "Repeats must be between 2 and 12 visits." };
  }
  if (!Number.isInteger(sessionCount) || sessionCount < 1 || sessionCount > 99) {
    return { error: "Sessions must be between 1 and 99." };
  }
  if (
    categoryId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      categoryId,
    )
  ) {
    return { error: "Pick a category." };
  }
  if (currency && !CURRENCIES.some((item) => item.id === currency)) {
    return { error: "Pick a currency." };
  }

  return {
    error: null as string | null,
    currency: currency || null,
    row: {
      name,
      duration_min: durationMin,
      price_cents: Math.round(price * 100),
      deposit_percent: depositPercent,
      deposit_short_lead_percent: shortLead as number | null,
      short_lead_days: shortLeadDays as number | null,
      deposit_returning_percent: returning as number | null,
      deposit_peak_percent: peak as number | null,
      note: note || null,
      location: location || null,
      meeting_kind: meetingKind,
      repeat_kind: repeatKind,
      repeat_count: isRepeating(repeatKind, repeatCount) ? repeatCount : 1,
      session_count: sessionCount,
      category_id: categoryId || null,
      listing_kind: listingKind,
      intake_fields: intake.fields,
      active: true,
    },
  };
}

type VendorClient = Awaited<ReturnType<typeof requireVendor>>["supabase"];

async function ownCategory(
  supabase: VendorClient,
  vendorId: string,
  categoryId: string | null,
) {
  if (!categoryId) return { error: null as string | null };
  const { data } = await supabase
    .from("service_categories")
    .select("id")
    .eq("id", categoryId)
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (!data) return { error: "Pick a category." };
  return { error: null as string | null };
}

async function writeService(
  supabase: VendorClient,
  vendorId: string,
  row: Record<string, unknown>,
  id?: string,
) {
  const payload = { ...row };
  const droppable = [
    "deposit_short_lead_percent",
    "short_lead_days",
    "deposit_returning_percent",
    "deposit_peak_percent",
    "repeat_kind",
    "repeat_count",
    "meeting_kind",
    "intake_fields",
    "category_id",
    "session_count",
  ];
  let last: string | null = null;
  for (let attempt = 0; attempt <= droppable.length; attempt++) {
    const result = id
      ? await supabase
          .from("services")
          .update(payload)
          .eq("id", id)
          .eq("vendor_id", vendorId)
      : await supabase.from("services").insert({ vendor_id: vendorId, ...payload });
    if (!result.error) return { error: null as string | null };
    last = result.error.message;
    const lower = last.toLowerCase();
    // listing_kind must not be dropped silently: vendors would lose appointment
    // vs service labels. Surface the migration hint instead.
    if (lower.includes("listing_kind")) {
      return { error: dbErrorMessage(last) };
    }
    const next =
      droppable.find((key) => key in payload && lower.includes(key)) ??
      droppable.find((key) => key in payload);
    if (!next) break;
    delete payload[next];
  }
  return { error: dbErrorMessage(last) };
}

export async function addPackage(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const parsed = packageFields(formData);
  if (parsed.error || !parsed.row) return { error: parsed.error };

  const owned = await ownCategory(supabase, user.id, parsed.row.category_id);
  if (owned.error) return { error: owned.error };

  if (!planHasGrowth(profile)) {
    parsed.row.repeat_kind = null;
    parsed.row.repeat_count = 1;
    parsed.row.session_count = 1;
    parsed.row.meeting_kind = null;
  }

  const written = await writeService(supabase, user.id, parsed.row);
  if (written.error) return { error: written.error };
  if (parsed.currency) {
    await supabase
      .from("profiles")
      .update({
        currency: parsed.currency,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);
  }
  refresh(profile.slug);
  return { error: null };
}

export async function updatePackage(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing package." };
  const parsed = packageFields(formData);
  if (parsed.error || !parsed.row) return { error: parsed.error };

  const owned = await ownCategory(supabase, user.id, parsed.row.category_id);
  if (owned.error) return { error: owned.error };

  const payload: Record<string, unknown> = { ...parsed.row };
  if (!planHasGrowth(profile)) {
    delete payload.repeat_kind;
    delete payload.repeat_count;
    delete payload.session_count;
    delete payload.meeting_kind;
  }

  const written = await writeService(supabase, user.id, payload, id);
  if (written.error) return { error: written.error };
  if (parsed.currency) {
    await supabase
      .from("profiles")
      .update({
        currency: parsed.currency,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);
  }
  refresh(profile.slug);
  return { error: null };
}

export async function removePackage(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing package." };

  const { error } = await supabase
    .from("services")
    .delete()
    .eq("id", id)
    .eq("vendor_id", user.id);

  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function addCategory(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const name = String(formData.get("name") ?? "").trim();
  const icon = String(formData.get("icon") ?? "").trim().slice(0, 8);
  if (name.length < 2) return { error: "Name the category." };
  if (name.length > 40) return { error: "Keep the category name under 40 characters." };

  const { data: last } = await supabase
    .from("service_categories")
    .select("sort_order")
    .eq("vendor_id", user.id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("service_categories").insert({
    vendor_id: user.id,
    name,
    icon,
    sort_order: ((last?.sort_order as number) ?? -1) + 1,
  });
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function updateCategory(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const icon = String(formData.get("icon") ?? "").trim().slice(0, 8);
  if (!id) return { error: "Missing category." };
  if (name.length < 2) return { error: "Name the category." };
  if (name.length > 40) return { error: "Keep the category name under 40 characters." };

  const { error } = await supabase
    .from("service_categories")
    .update({ name, icon })
    .eq("id", id)
    .eq("vendor_id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function removeCategory(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing category." };

  const { error } = await supabase
    .from("service_categories")
    .delete()
    .eq("id", id)
    .eq("vendor_id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function moveCategory(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  const dir = Number(formData.get("dir"));
  if (!id || (dir !== -1 && dir !== 1)) return { error: "Could not move that category." };

  const { data: rows, error } = await supabase
    .from("service_categories")
    .select("id, sort_order")
    .eq("vendor_id", user.id)
    .order("sort_order", { ascending: true });
  if (error) return { error: dbErrorMessage(error.message) };

  const list = rows ?? [];
  const index = list.findIndex((row) => row.id === id);
  const swap = index + dir;
  if (index < 0 || swap < 0 || swap >= list.length) return { error: null };

  const a = list[index];
  const b = list[swap];
  await supabase
    .from("service_categories")
    .update({ sort_order: b.sort_order as number })
    .eq("id", a.id)
    .eq("vendor_id", user.id);
  await supabase
    .from("service_categories")
    .update({ sort_order: a.sort_order as number })
    .eq("id", b.id)
    .eq("vendor_id", user.id);
  refresh(profile.slug);
  return { error: null };
}

export async function saveHeroLine(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const heroLine = String(formData.get("heroLine") ?? "").trim();
  if (heroLine.length > HERO_LINE_MAX) {
    return { error: `Keep the line under ${HERO_LINE_MAX} characters.` };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      hero_line: heroLine || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function saveAbout(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const about = String(formData.get("about") ?? "").trim();
  if (about.length > ABOUT_MAX) {
    return { error: `Keep the about text under ${ABOUT_MAX} characters.` };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      about_body: about || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function saveExpectBody(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const expectBody = String(formData.get("expectBody") ?? "").trim();
  if (expectBody.length > EXPECT_MAX) {
    return { error: `Keep what to expect under ${EXPECT_MAX} characters.` };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      expect_body: expectBody || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function saveCancelPolicy(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const cancelPolicy = String(formData.get("cancelPolicy") ?? "").trim();
  if (cancelPolicy.length > CANCEL_POLICY_MAX) {
    return {
      error: `Keep the cancel policy under ${CANCEL_POLICY_MAX} characters.`,
    };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      cancel_policy: cancelPolicy || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function saveClientNotes(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();
  if (!id) return { error: "Missing client." };
  if (notes.length > 2000) {
    return { error: "Keep notes under 2000 characters." };
  }

  const { error } = await supabase
    .from("clients")
    .update({
      notes,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("vendor_id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  revalidatePath("/dashboard/clients");
  return { error: null };
}

async function nextSortOrder(
  supabase: VendorClient,
  table: "page_testimonials" | "page_faqs",
  vendorId: string,
) {
  const { data: last } = await supabase
    .from(table)
    .select("sort_order")
    .eq("vendor_id", vendorId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  return ((last?.sort_order as number) ?? -1) + 1;
}

async function moveOwned(
  table: "page_testimonials" | "page_faqs",
  formData: FormData,
) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  const dir = Number(formData.get("dir"));
  if (!id || (dir !== -1 && dir !== 1)) return { error: "Could not move that." };

  const { data: rows, error } = await supabase
    .from(table)
    .select("id, sort_order")
    .eq("vendor_id", user.id)
    .order("sort_order", { ascending: true });
  if (error) return { error: dbErrorMessage(error.message) };

  const list = rows ?? [];
  const index = list.findIndex((row) => row.id === id);
  const swap = index + dir;
  if (index < 0 || swap < 0 || swap >= list.length) return { error: null };

  const a = list[index];
  const b = list[swap];
  await supabase
    .from(table)
    .update({ sort_order: b.sort_order as number })
    .eq("id", a.id)
    .eq("vendor_id", user.id);
  await supabase
    .from(table)
    .update({ sort_order: a.sort_order as number })
    .eq("id", b.id)
    .eq("vendor_id", user.id);
  refresh(profile.slug);
  return { error: null };
}

export async function addQuote(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const quote = String(formData.get("quote") ?? "").trim();
  const attribution = String(formData.get("attribution") ?? "").trim();
  const detail = String(formData.get("detail") ?? "").trim();
  if (quote.length < 8) return { error: "Add what they said." };
  if (quote.length > QUOTE_MAX) return { error: `Keep the quote under ${QUOTE_MAX} characters.` };
  if (attribution.length < 2) return { error: "Add a name." };
  if (attribution.length > ATTRIBUTION_MAX) {
    return { error: `Keep the name under ${ATTRIBUTION_MAX} characters.` };
  }
  if (detail.length > QUOTE_DETAIL_MAX) {
    return { error: `Keep the note under ${QUOTE_DETAIL_MAX} characters.` };
  }

  const { count } = await supabase
    .from("page_testimonials")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", user.id);
  if ((count ?? 0) >= MAX_QUOTES) {
    return { error: `Keep it to ${MAX_QUOTES} quotes.` };
  }

  const { error } = await supabase.from("page_testimonials").insert({
    vendor_id: user.id,
    quote,
    attribution,
    detail,
    sort_order: await nextSortOrder(supabase, "page_testimonials", user.id),
  });
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function updateQuote(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  const quote = String(formData.get("quote") ?? "").trim();
  const attribution = String(formData.get("attribution") ?? "").trim();
  const detail = String(formData.get("detail") ?? "").trim();
  if (!id) return { error: "Missing quote." };
  if (quote.length < 8) return { error: "Add what they said." };
  if (quote.length > QUOTE_MAX) return { error: `Keep the quote under ${QUOTE_MAX} characters.` };
  if (attribution.length < 2) return { error: "Add a name." };
  if (attribution.length > ATTRIBUTION_MAX) {
    return { error: `Keep the name under ${ATTRIBUTION_MAX} characters.` };
  }
  if (detail.length > QUOTE_DETAIL_MAX) {
    return { error: `Keep the note under ${QUOTE_DETAIL_MAX} characters.` };
  }

  const { error } = await supabase
    .from("page_testimonials")
    .update({ quote, attribution, detail })
    .eq("id", id)
    .eq("vendor_id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function removeQuote(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing quote." };
  const { error } = await supabase
    .from("page_testimonials")
    .delete()
    .eq("id", id)
    .eq("vendor_id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function moveQuote(formData: FormData) {
  return moveOwned("page_testimonials", formData);
}

export async function addFaq(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const question = String(formData.get("question") ?? "").trim();
  const answer = String(formData.get("answer") ?? "").trim();
  if (question.length < 4) return { error: "Add a question." };
  if (question.length > FAQ_Q_MAX) {
    return { error: `Keep the question under ${FAQ_Q_MAX} characters.` };
  }
  if (answer.length < 4) return { error: "Add an answer." };
  if (answer.length > FAQ_A_MAX) {
    return { error: `Keep the answer under ${FAQ_A_MAX} characters.` };
  }

  const { count } = await supabase
    .from("page_faqs")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", user.id);
  if ((count ?? 0) >= MAX_FAQS) {
    return { error: `Keep it to ${MAX_FAQS} questions.` };
  }

  const { error } = await supabase.from("page_faqs").insert({
    vendor_id: user.id,
    question,
    answer,
    sort_order: await nextSortOrder(supabase, "page_faqs", user.id),
  });
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function updateFaq(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  const question = String(formData.get("question") ?? "").trim();
  const answer = String(formData.get("answer") ?? "").trim();
  if (!id) return { error: "Missing question." };
  if (question.length < 4) return { error: "Add a question." };
  if (question.length > FAQ_Q_MAX) {
    return { error: `Keep the question under ${FAQ_Q_MAX} characters.` };
  }
  if (answer.length < 4) return { error: "Add an answer." };
  if (answer.length > FAQ_A_MAX) {
    return { error: `Keep the answer under ${FAQ_A_MAX} characters.` };
  }

  const { error } = await supabase
    .from("page_faqs")
    .update({ question, answer })
    .eq("id", id)
    .eq("vendor_id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function removeFaq(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing question." };
  const { error } = await supabase
    .from("page_faqs")
    .delete()
    .eq("id", id)
    .eq("vendor_id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function moveFaq(formData: FormData) {
  return moveOwned("page_faqs", formData);
}

export async function saveHours(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const raw = String(formData.get("hours") ?? "[]");

  let rows: Array<{ weekday: number; open: boolean; start: string; end: string }>;
  try {
    rows = JSON.parse(raw);
  } catch {
    return { error: "Could not read hours." };
  }

  const openRows = rows.filter((row) => row.open);
  for (const row of openRows) {
    if (timeToMinutes(row.end) <= timeToMinutes(row.start)) {
      return { error: "End time must be after start." };
    }
  }

  const inserts = openRows.map((row) => ({
    vendor_id: user.id,
    weekday: row.weekday,
    start_min: timeToMinutes(row.start),
    end_min: timeToMinutes(row.end),
  }));

  // Replace without wiping first: write new rows, then delete stale ones.
  // Empty schedule: delete all. Non-empty: insert first, then remove rows not in the new set.
  if (inserts.length === 0) {
    const { error: clearError } = await supabase
      .from("availability")
      .delete()
      .eq("vendor_id", user.id);
    if (clearError) return { error: dbErrorMessage(clearError.message) };
  } else {
    const { data: previous } = await supabase
      .from("availability")
      .select("id")
      .eq("vendor_id", user.id);
    const { error } = await supabase.from("availability").insert(inserts);
    if (error) return { error: dbErrorMessage(error.message) };
    const staleIds = (previous ?? []).map((row) => row.id as string).filter(Boolean);
    if (staleIds.length) {
      const { error: clearError } = await supabase
        .from("availability")
        .delete()
        .in("id", staleIds);
      if (clearError) return { error: dbErrorMessage(clearError.message) };
    }
  }

  refresh(profile.slug);
  return { error: null };
}

export async function savePayout(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const country = String(formData.get("country") ?? "NG").toUpperCase();
  const current = ((profile.country as string) || "NG").toUpperCase();
  const offered = new Set<string>(COUNTRIES.map((item) => item.id));
  if (!offered.has(country) && country !== current) {
    return { error: `${NO_PAYOUT_MESSAGE} Pick one of those countries.` };
  }
  const meta = countryMeta(country);

  const { error } = await supabase
    .from("profiles")
    .update({
      country: meta.id,
      currency: meta.currency,
      timezone: meta.timezone,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  revalidatePath("/dashboard/settings");
  return { error: null };
}

export async function saveWhatsapp(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const whatsapp = String(formData.get("whatsapp") ?? "").trim();
  const before = phoneDigits(profile.whatsapp ?? "");
  const after = phoneDigits(whatsapp);
  const { error } = await supabase
    .from("profiles")
    .update({
      whatsapp: whatsapp || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) return { error: dbErrorMessage(error.message) };
  if (before !== after) {
    await notifyAccountChange({
      to: user.email,
      kind: "whatsapp",
      detail: whatsapp || "Removed",
    });
  }
  refresh(profile.slug);
  revalidatePath("/dashboard/settings");
  return { error: null };
}

export async function saveDisplayName(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const displayName = String(formData.get("displayName") ?? "").trim();
  if (displayName.length < 2) return { error: "Give the page a name." };

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: displayName,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function saveBio(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const bio = String(formData.get("bio") ?? "").trim();
  if (bio.length > 280) return { error: "Keep the intro under 280 characters." };

  const { error } = await supabase
    .from("profiles")
    .update({
      bio: bio || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  revalidatePath("/dashboard/settings");
  return { error: null };
}

export async function resolveBank(formData: FormData) {
  const { profile } = await requireVendor();
  const country = ((profile.country as string) || "NG").toUpperCase();
  if (!PAYSTACK_COUNTRIES.has(country)) {
    return { error: NO_PAYOUT_MESSAGE, name: null };
  }

  const bankCode = String(formData.get("bankCode") ?? "").trim();
  const accountNumber = String(formData.get("accountNumber") ?? "").trim();
  if (!bankCode || accountNumber.length < 8) {
    return { error: "Pick a bank and enter the account number.", name: null };
  }

  try {
    const resolved = await resolvePaystackAccount(accountNumber, bankCode);
    return { error: null, name: resolved.account_name };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not verify that account.",
      name: null,
    };
  }
}

export async function saveBank(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const stepped = await requireAal2(supabase);
  if (stepped) return stepped;
  const country = ((profile.country as string) || "NG").toUpperCase();
  if (!PAYSTACK_COUNTRIES.has(country)) {
    return { error: NO_PAYOUT_MESSAGE };
  }

  const bankCode = String(formData.get("bankCode") ?? "").trim();
  const accountNumber = String(formData.get("accountNumber") ?? "").trim();
  if (!bankCode || accountNumber.length < 8) {
    return { error: "Pick a bank and enter the account number." };
  }

  try {
    const resolved = await resolvePaystackAccount(accountNumber, bankCode);
    const code = await upsertPaystackSubaccount({
      code: profile.paystack_subaccount,
      businessName: profile.display_name || "Held page",
      bankCode,
      accountNumber,
      percentageCharge: heldPlatformFeePercent({
        plan_status: profile.plan_status as string | null,
        plan_expires_at: profile.plan_expires_at as string | null,
        plan_tier: profile.plan_tier as string | null,
      }),
    });

    const changed =
      bankCode !== (profile.bank_code ?? "") ||
      accountNumber !== (profile.account_number ?? "");

    const { error } = await supabase.from("payout_accounts").upsert({
      vendor_id: user.id,
      bank_code: bankCode,
      account_number: accountNumber,
      account_name: resolved.account_name,
      paystack_subaccount: code,
      updated_at: new Date().toISOString(),
    });

    if (error) return { error: dbErrorMessage(error.message) };
    if (changed) {
      const tail = accountNumber.slice(-4);
      await notifyAccountChange({
        to: user.email,
        kind: "bank",
        detail: `${resolved.account_name} · ending ${tail}`,
      });
    }
    refresh(profile.slug);
    revalidatePath("/dashboard/settings");
    return { error: null, name: resolved.account_name };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save the bank.",
    };
  }
}

export async function startPlan(formData: FormData) {
  const { user } = await requireVendor();
  const intervalRaw = String(formData.get("interval") ?? "monthly");
  const tierRaw = String(formData.get("tier") ?? "pro");
  const tier = tierRaw === "pro" || tierRaw === "starter" || tierRaw === "growth" ? "pro" : "";
  if (!isPlanInterval(intervalRaw)) return { error: "Pick monthly or yearly." };
  if (!isPlanTier(tier)) return { error: "Pick Pro." };
  if (!user.email) return { error: "Your account has no email." };

  const origin = publicAppUrl();
  const reference = `hp_${user.id.replace(/-/g, "").slice(0, 12)}_p${intervalRaw[0]}_${Date.now()}`;

  let url: string;
  try {
    const plans = await heldPlanCodes();
    const session = await initializeHeldPlan({
      email: user.email,
      planCode: plans.pro[intervalRaw],
      amount: planAmountCents(intervalRaw, "pro"),
      reference,
      callbackUrl: `${origin}/dashboard/billing/success?reference=${reference}`,
      metadata: {
        kind: "held_plan",
        vendor_id: user.id,
        interval: intervalRaw,
        tier: "pro",
      },
    });
    url = session.authorization_url;
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not start Held.",
    };
  }

  redirect(url);
}

export async function cancelPlan() {
  const { user, profile } = await requireVendor();
  if (!profile.paystack_subscription_code || !profile.paystack_email_token) {
    return { error: "No Paystack plan to cancel." };
  }

  try {
    await disablePaystackSubscription(
      profile.paystack_subscription_code,
      profile.paystack_email_token,
    );
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not cancel Held.",
    };
  }

  const { createAdminSupabase } = await import("@/lib/supabase/admin");
  const { error } = await createAdminSupabase()
    .from("profiles")
    .update({
      plan_status: "canceled",
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) return { error: dbErrorMessage(error.message) };
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/billing");
  return { error: null };
}

export async function saveRules(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const bufferMin = Number(formData.get("bufferMin"));
  const leadMin = Number(formData.get("leadMin"));
  const travelBufferMin = Number(formData.get("travelBufferMin"));
  const bookingWindowDays = Number(formData.get("bookingWindowDays"));
  const sameDayBooking = formData.get("sameDayBooking") === "1";
  if (Number.isNaN(bufferMin) || bufferMin < 0 || bufferMin > 180) {
    return { error: "Gap must be between 0 and 180 minutes." };
  }
  if (Number.isNaN(leadMin) || leadMin < 0 || leadMin > 1440) {
    return { error: "Notice must be between 0 and 1440 minutes." };
  }
  if (Number.isNaN(travelBufferMin) || travelBufferMin < 0 || travelBufferMin > 120) {
    return { error: "Travel gap must be between 0 and 120 minutes." };
  }
  if (
    Number.isNaN(bookingWindowDays) ||
    bookingWindowDays < 7 ||
    bookingWindowDays > 90
  ) {
    return { error: "Booking window must be between 7 and 90 days." };
  }

  const patch: Record<string, unknown> = {
    buffer_min: bufferMin,
    lead_min: leadMin,
    updated_at: new Date().toISOString(),
  };
  patch.travel_buffer_min = travelBufferMin;
  patch.booking_window_days = bookingWindowDays;
  patch.same_day_booking = sameDayBooking;

  let { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  let proToolsMissing = false;
  if (
    error &&
    /travel_buffer_min|booking_window_days|same_day_booking/i.test(error.message)
  ) {
    delete patch.travel_buffer_min;
    delete patch.booking_window_days;
    delete patch.same_day_booking;
    proToolsMissing = true;
    ({ error } = await supabase.from("profiles").update(patch).eq("id", user.id));
  }

  if (error) return { error: dbErrorMessage(error.message) };
  if (proToolsMissing) {
    return {
      error:
        "Travel gap, booking window, and same day settings need supabase/migrations/026_pro_tools.sql in the Supabase SQL Editor.",
    };
  }
  refresh(profile.slug);
  return { error: null };
}

export async function saveBookingTerms(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const terms = parseBookingTerms(formData.get("bookingTerms"));
  const { error } = await supabase
    .from("profiles")
    .update({
      booking_terms: terms,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) {
    if (/booking_terms/i.test(error.message)) {
      return {
        error:
          "Language settings need supabase/migrations/026_pro_tools.sql in the Supabase SQL Editor.",
      };
    }
    return { error: dbErrorMessage(error.message) };
  }
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/services");
  revalidatePath("/dashboard/bookings");
  revalidatePath("/dashboard", "layout");
  return { error: null };
}

export async function addBlock(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const dateId = String(formData.get("date") ?? "").trim();
  const start = String(formData.get("start") ?? "00:00");
  const end = String(formData.get("end") ?? "23:59");
  const reason = String(formData.get("reason") ?? "").trim();
  const timezone = (profile.timezone as string) || "Africa/Lagos";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateId)) {
    return { error: "Pick a day to close." };
  }
  if (timeToMinutes(end) <= timeToMinutes(start)) {
    return { error: "End time must be after start." };
  }

  const { error } = await supabase.from("time_blocks").insert({
    vendor_id: user.id,
    starts_at: instantFromZoned(dateId, timeToMinutes(start), timezone).toISOString(),
    ends_at: instantFromZoned(dateId, timeToMinutes(end), timezone).toISOString(),
    reason: reason || null,
  });

  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function removeBlock(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing block." };

  const { error } = await supabase
    .from("time_blocks")
    .delete()
    .eq("id", id)
    .eq("vendor_id", user.id);

  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  return { error: null };
}

export async function setBookingStatus(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id) return { error: "Missing booking." };
  if (status !== "completed" && status !== "no_show") {
    return { error: "Pick complete or did not show." };
  }

  const patch: Record<string, unknown> = { status };
  if (status === "completed") {
    patch.completed_at = new Date().toISOString();
  }
  if (status === "no_show") {
    const outcome = String(formData.get("no_show_outcome") ?? "forfeit").trim();
    const note = String(formData.get("no_show_note") ?? "").trim();
    const allowed = new Set(["forfeit", "waived", "partial_refund", "rebook"]);
    patch.no_show_at = new Date().toISOString();
    patch.no_show_outcome = allowed.has(outcome) ? outcome : "forfeit";
    if (note) patch.no_show_note = note.slice(0, 400);
  }

  let { data, error } = await supabase
    .from("bookings")
    .update(patch)
    .eq("id", id)
    .eq("vendor_id", user.id)
    .eq("status", "confirmed")
    .select("id");

  if (
    error &&
    (error.message.toLowerCase().includes("completed_at") ||
      error.message.toLowerCase().includes("no_show"))
  ) {
    delete patch.completed_at;
    delete patch.no_show_at;
    delete patch.no_show_outcome;
    delete patch.no_show_note;
    ({ data, error } = await supabase
      .from("bookings")
      .update(patch)
      .eq("id", id)
      .eq("vendor_id", user.id)
      .eq("status", "confirmed")
      .select("id"));
  }

  if (error) return { error: dbErrorMessage(error.message) };
  if (status === "completed" && data?.[0]) {
    try {
      const { createAdminSupabase } = await import("@/lib/supabase/admin");
      const { markSessionUsed } = await import("@/lib/client-packages");
      await markSessionUsed(createAdminSupabase(), id);
    } catch {
      // Used count is extra. The booking status already changed.
    }
  }
  refresh(profile.slug);
  return { error: null };
}

export async function cancelBookingByPro(formData: FormData) {
  const { user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing booking." };

  const { createAdminSupabase } = await import("@/lib/supabase/admin");
  const { cancelVendorBooking } = await import("@/lib/booking-pro");
  const result = await cancelVendorBooking(createAdminSupabase(), id, user.id);
  if (!result.ok) return { error: result.error };

  revalidatePath("/dashboard/bookings");
  refresh(profile.slug);
  return { error: null };
}

export async function rescheduleBookingByPro(formData: FormData) {
  const { user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "");
  const dateId = String(formData.get("date") ?? "").trim();
  const start = String(formData.get("start") ?? "").trim();
  if (!id) return { error: "Missing booking." };

  const { createAdminSupabase } = await import("@/lib/supabase/admin");
  const { rescheduleVendorBooking } = await import("@/lib/booking-pro");
  const result = await rescheduleVendorBooking(createAdminSupabase(), {
    bookingId: id,
    vendorId: user.id,
    dateId,
    start,
  });
  if (!result.ok) return { error: result.error };

  revalidatePath("/dashboard/bookings");
  refresh(profile.slug);
  return { error: null };
}

export async function disconnectGoogle() {
  const { user, profile } = await requireVendor();
  const { error } = await patchProfileSecrets(user.id, {
    google_refresh_token: null,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(profile.slug);
  revalidatePath("/dashboard/settings");
  return { error: null };
}

export async function pushLastBookingToGoogle() {
  const { user, profile } = await requireVendor();
  if (!profile.google_refresh_token) {
    return { error: "Connect Google first." };
  }
  if (!isServiceRoleConfigured()) {
    return { error: "Calendar write is not on yet." };
  }
  const { createAdminSupabase } = await import("@/lib/supabase/admin");
  const { syncGoogleEvent } = await import("@/lib/meeting");
  const { getHeldCalendarEventLink } = await import("@/lib/google-calendar");
  const admin = createAdminSupabase();
  const { data: booking } = await admin
    .from("bookings")
    .select("id, google_event_id")
    .eq("vendor_id", user.id)
    .eq("status", "confirmed")
    .order("starts_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!booking?.id) {
    return { error: "Add a confirmed booking first, then write it here." };
  }
  const calendar = await syncGoogleEvent(admin, booking.id as string);
  if (!calendar.ok) {
    return {
      error:
        calendar.error ??
        "Google Calendar did not update. Add calendar.events in Google Cloud Data Access, then connect Google again.",
    };
  }
  const url = await getHeldCalendarEventLink({
    refreshToken: profile.google_refresh_token,
    calendarId: profile.google_calendar_id,
    eventId: calendar.eventId ?? (booking.google_event_id as string | null),
  });
  refresh(profile.slug);
  revalidatePath("/dashboard/settings");
  return { error: null as string | null, url };
}

export async function disconnectZoom() {
  const { user, profile } = await requireVendor();
  const { error } = await patchProfileSecrets(user.id, {
    zoom_refresh_token: null,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(profile.slug);
  revalidatePath("/dashboard/settings");
  return { error: null };
}

export async function savePhoto(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size < 1) {
    return { error: "Pick a photo." };
  }
  if (file.size > 1_500_000) return { error: "Keep the photo under 1.5 MB." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { error: "Use a JPG, PNG, or WebP photo." };
  }

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  try {
    const { createAdminSupabase } = await import("@/lib/supabase/admin");
    const admin = createAdminSupabase();
    const path = `${user.id}/page.${ext}`;
    const { error: uploadError } = await admin.storage
      .from("page-photos")
      .upload(path, file, {
        upsert: true,
        contentType: file.type,
      });
    if (uploadError) return { error: dbErrorMessage(uploadError.message) };
    const { data } = admin.storage.from("page-photos").getPublicUrl(path);
    const { error } = await supabase
      .from("profiles")
      .update({
        logo_url: `${data.publicUrl}?v=${Date.now()}`,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);
    if (error) return { error: dbErrorMessage(error.message) };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? dbErrorMessage(error.message)
          : "Could not save the photo.",
    };
  }

  refresh(profile.slug);
  revalidatePath("/");
  revalidatePath("/dashboard/settings");
  return { error: null };
}

export async function removePhoto() {
  const { supabase, user, profile } = await requireVendor();
  const { error } = await supabase
    .from("profiles")
    .update({
      logo_url: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) return { error: dbErrorMessage(error.message) };
  refresh(profile.slug);
  revalidatePath("/");
  revalidatePath("/dashboard/settings");
  return { error: null };
}

export async function draftHeldPackages(formData: FormData): Promise<{
  error: string | null;
  packages: DraftPackage[];
}> {
  const { profile } = await requireVendor();
  const text = String(formData.get("text") ?? "").trim();
  if (text.length < 8) {
    return { error: "Write a bit more about how you work.", packages: [] };
  }
  const packages = await draftPackages({
    text,
    bio: String(formData.get("bio") ?? profile.bio ?? ""),
    currency: String(formData.get("currency") ?? profile.currency ?? "NGN"),
  });
  if (packages.length === 0) {
    return { error: "Could not draft packages. Add one by hand.", packages: [] };
  }
  return { error: null, packages };
}

export async function saveHeldReview(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const body = String(formData.get("body") ?? "").trim();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const trade = String(formData.get("trade") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const rating = Math.round(Number(formData.get("rating") ?? 5));

  if (body.length < REVIEW_BODY_MIN) {
    return { error: `Write at least ${REVIEW_BODY_MIN} characters.` };
  }
  if (body.length > REVIEW_BODY_MAX) {
    return { error: `Keep it to ${REVIEW_BODY_MAX} characters.` };
  }
  if (displayName.length < 2) return { error: "Add the name to show." };
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return { error: "Pick 1 to 5 stars." };
  }

  const { error } = await supabase.from("held_reviews").upsert(
    {
      vendor_id: user.id,
      body,
      display_name: displayName,
      trade: trade || null,
      city: city || null,
      rating,
      publish: true,
      source: "in_app",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "vendor_id" },
  );
  if (error) {
    if (reviewTableMissing(error.message)) {
      return {
        error:
          "Review table is missing. Run supabase/migrations/011_reviews.sql in the Supabase SQL Editor.",
      };
    }
    return { error: dbErrorMessage(error.message) };
  }
  refresh(profile.slug);
  revalidatePath("/");
  return { error: null };
}

export async function hideReviewPrompt() {
  const { supabase, user, profile } = await requireVendor();
  const { error } = await supabase
    .from("profiles")
    .update({
      review_prompt_hidden_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error && !reviewTableMissing(error.message)) {
    return { error: dbErrorMessage(error.message) };
  }
  refresh(profile.slug);
  return { error: null };
}

export async function cancelSeriesRemaining(formData: FormData) {
  const { supabase, user, profile } = await requireVendor();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { error: "Missing series." };
  const { data: series } = await supabase
    .from("booking_series")
    .select("id")
    .eq("id", id)
    .eq("vendor_id", user.id)
    .maybeSingle();
  if (!series) return { error: "Series not found." };
  try {
    const { createAdminSupabase } = await import("@/lib/supabase/admin");
    const { cancelRemainingSeries } = await import("@/lib/series");
    const result = await cancelRemainingSeries(createAdminSupabase(), id);
    if (result.error) return { error: result.error };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not cancel the series.",
    };
  }
  refresh(profile.slug);
  return { error: null };
}

export async function createManualBooking(input: {
  name: string;
  email: string;
  phone: string;
  serviceId: string;
  date: string;
  start: string;
  depositPaid: boolean;
  notes: string;
  notify: boolean;
  bookSeries?: boolean;
}) {
  const { supabase, user, profile } = await requireVendor();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const dateId = input.date.trim();
  const start = input.start.trim();
  const notes = input.notes.trim().slice(0, 500);

  if (name.length < 2) return { error: "Add the client’s name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Add a real email." };
  }
  const { phoneLooksValid } = await import("@/lib/phone");
  if (!phoneLooksValid(phone)) return { error: "Add a real phone number." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateId) || !/^\d{2}:\d{2}$/.test(start)) {
    return { error: "Pick a day and a time." };
  }

  const rules = parseSchedulingRules(profile as Record<string, unknown>);
  const timezone = (profile.timezone as string) || "Africa/Lagos";
  if (bookingWindowBlocked(dateId, timezone, rules)) {
    return { error: "That day is outside the booking window." };
  }

  let { data: service } = await supabase
    .from("services")
    .select(
      "id, duration_min, price_cents, deposit_percent, active, repeat_kind, repeat_count",
    )
    .eq("id", input.serviceId)
    .eq("vendor_id", user.id)
    .maybeSingle();
  if (!service) {
    const retry = await supabase
      .from("services")
      .select("id, duration_min, price_cents, deposit_percent, active")
      .eq("id", input.serviceId)
      .eq("vendor_id", user.id)
      .maybeSingle();
    service = retry.data as typeof service;
  }
  if (!service?.active) return { error: "That package is not available." };

  const durationMin = service.duration_min as number;
  const { listVendorSlots } = await import("@/lib/availability");
  const slots = await listVendorSlots(
    supabase,
    user.id,
    timezone,
    dateId,
    durationMin,
    slotListOptions(rules),
  );
  if (!slots.some((slot) => slot.start === start)) {
    return { error: "That time is not open. Pick another." };
  }

  const { depositCents } = await import("@/lib/money");
  const unit = input.depositPaid
    ? depositCents(service.price_cents / 100, service.deposit_percent as number)
    : 0;

  const kind = parseRepeatKind((service as { repeat_kind?: unknown }).repeat_kind);
  const count = parseRepeatCount((service as { repeat_count?: unknown }).repeat_count);
  if (
    input.bookSeries &&
    isRepeating(kind, count) &&
    kind &&
    planHasGrowth(profile)
  ) {
    const { createAdminSupabase } = await import("@/lib/supabase/admin");
    const admin = createAdminSupabase();
    const { createBookingSeries, findSeriesOccurrences } = await import(
      "@/lib/series"
    );
    const planned = await findSeriesOccurrences({
      supabase: admin,
      vendorId: user.id,
      timezone,
      dateId,
      start,
      durationMin,
      kind,
      count,
      leadMin: rules.leadMin,
      bufferMin: effectiveBuffer(rules),
      sameDayBooking: rules.sameDayBooking,
    });
    if (!planned.ok) return { error: planned.error };
    const series = await createBookingSeries(admin, {
      vendorId: user.id,
      serviceId: service.id as string,
      email,
      name,
      phone,
      kind,
      count: planned.occurrences.length,
    });
    if (!series.id) return { error: dbErrorMessage(series.error?.message) };
    const rows = planned.occurrences.map((item) => ({
      vendor_id: user.id,
      service_id: service.id,
      customer_name: name,
      customer_email: email,
      customer_phone: phone,
      starts_at: item.startsAt,
      ends_at: item.endsAt,
      status: "confirmed",
      deposit_cents: unit,
      series_id: series.id,
      series_index: item.index,
      ...(input.depositPaid
        ? { manual_payment_confirmed_at: new Date().toISOString() }
        : {}),
      ...(notes ? { notes } : {}),
    }));
    const inserted = await admin.from("bookings").insert(rows).select("id, starts_at");
    if (inserted.error || !inserted.data?.[0]) {
      await admin.from("booking_series").delete().eq("id", series.id);
      return { error: dbErrorMessage(inserted.error?.message) };
    }
    const first = [...inserted.data].sort((a, b) =>
      String(a.starts_at).localeCompare(String(b.starts_at)),
    )[0];
    for (const row of inserted.data) {
      const notice = await afterManualBooking(
        row.id as string,
        Boolean(input.notify && input.depositPaid && row.id === first.id),
        false,
      );
      if (notice && row.id === first.id) {
        refresh(profile.slug);
        return { error: null, notice };
      }
    }
    refresh(profile.slug);
    return { error: null, notice: null };
  }

  const startMin = timeToMinutes(start);
  const endMin = startMin + durationMin;
  const startsAt = instantFromZoned(dateId, startMin, timezone);
  const endsAt =
    endMin >= 24 * 60
      ? instantFromZoned(addCalendarDays(dateId, 1), endMin - 24 * 60, timezone)
      : instantFromZoned(dateId, endMin, timezone);

  const row: Record<string, unknown> = {
    vendor_id: user.id,
    service_id: service.id,
    customer_name: name,
    customer_email: email,
    customer_phone: phone,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    status: "confirmed",
    deposit_cents: unit,
  };
  if (input.depositPaid) {
    row.manual_payment_confirmed_at = new Date().toISOString();
  }
  if (notes) row.notes = notes;

  const { data: booking, error } = await supabase
    .from("bookings")
    .insert(row)
    .select("id")
    .single();
  if (error || !booking) {
    const retry = { ...row };
    delete retry.notes;
    const again = await supabase.from("bookings").insert(retry).select("id").single();
    if (again.error || !again.data) {
      return { error: dbErrorMessage(error?.message ?? again.error?.message ?? "Could not save.") };
    }
    const notice = await afterManualBooking(
      again.data.id as string,
      input.notify && input.depositPaid,
      input.depositPaid,
    );
    refresh(profile.slug);
    return { error: null, notice };
  }

  const notice = await afterManualBooking(booking.id as string, input.notify, input.depositPaid);
  refresh(profile.slug);
  return { error: null, notice };
}

async function afterManualBooking(
  bookingId: string,
  notify: boolean,
  grantPack: boolean,
): Promise<string | null> {
  let calendarError: string | null = null;
  try {
    const { createAdminSupabase } = await import("@/lib/supabase/admin");
    const { syncGoogleEvent } = await import("@/lib/payment-fulfill");
    const admin = createAdminSupabase();
    const calendar = await syncGoogleEvent(admin, bookingId);
    if (!calendar.ok && !calendar.skipped) {
      calendarError = `The date is saved. Google Calendar did not update. ${calendar.error ?? "Reconnect Google in Settings."}`;
    }
    if (grantPack) {
      const { grantOnPaidBooking } = await import("@/lib/client-packages");
      await grantOnPaidBooking(admin, bookingId);
    }
  } catch (err) {
    console.error("Post-booking extras failed", err);
    calendarError =
      err instanceof Error
        ? err.message
        : "The date is saved. Google Calendar did not update.";
  }
  if (!notify) return calendarError;
  try {
    const { notifyBooking } = await import("@/lib/notify");
    await notifyBooking(bookingId);
  } catch {
    // Booking is saved. Mail can fail without undoing that.
  }
  return calendarError;
}
