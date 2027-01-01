export function isMissingSchema(message?: string | null) {
  const text = (message ?? "").toLowerCase();
  return (
    text.includes("schema cache") ||
    text.includes("could not find the table") ||
    (text.includes("relation") && text.includes("does not exist"))
  );
}

export function dbErrorMessage(message?: string | null) {
  if (!message) return null;
  if ((message ?? "").toLowerCase().includes("payout_accounts")) {
    return "Bank table is missing. Run supabase/migrations/005_payout_bank.sql in the Supabase SQL Editor.";
  }
  if ((message ?? "").toLowerCase().includes("plan_expires_at")) {
    return "Plan columns are missing. Run supabase/migrations/006_plan.sql in the Supabase SQL Editor.";
  }
  if ((message ?? "").toLowerCase().includes("plan_tier")) {
    return "Plan tiers need supabase/migrations/030_free_pro_pricing.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("held_fee_cents") ||
    (message ?? "").toLowerCase().includes("held_fee_percent")
  ) {
    return "Held fee columns need supabase/migrations/030_free_pro_pricing.sql in the Supabase SQL Editor.";
  }
  if ((message ?? "").toLowerCase().includes("notified_at")) {
    return "Notify column is missing. Run supabase/migrations/007_notify.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("services.note") ||
    ((message ?? "").toLowerCase().includes("column") &&
      (message ?? "").toLowerCase().includes("note"))
  ) {
    return "Package notes need supabase/migrations/008_open_packages.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("booking_terms") ||
    (message ?? "").toLowerCase().includes("travel_buffer_min") ||
    (message ?? "").toLowerCase().includes("booking_window_days") ||
    (message ?? "").toLowerCase().includes("same_day_booking")
  ) {
    return "Pro tools need supabase/migrations/026_pro_tools.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("buffer_min") ||
    (message ?? "").toLowerCase().includes("lead_min") ||
    (message ?? "").toLowerCase().includes("reminder_sent_at") ||
    (message ?? "").toLowerCase().includes("page-photos")
  ) {
    return "Run supabase/migrations/009_ops.sql in the Supabase SQL Editor.";
  }
  if ((message ?? "").toLowerCase().includes("held_reviews")) {
    return "Review table is missing. Run supabase/migrations/011_reviews.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("session_count") ||
    (message ?? "").toLowerCase().includes("client_packages") ||
    (message ?? "").toLowerCase().includes("client_package_id")
  ) {
    return "Session balances need supabase/migrations/013_client_packages.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("service_categories") ||
    (message ?? "").toLowerCase().includes("category_id")
  ) {
    return "Package categories need supabase/migrations/014_categories.sql in the Supabase SQL Editor.";
  }
  if ((message ?? "").toLowerCase().includes("listing_kind")) {
    return "Appointment vs service listings need supabase/migrations/032_listing_kind.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("hero_line") ||
    (message ?? "").toLowerCase().includes("about_body") ||
    (message ?? "").toLowerCase().includes("page_testimonials") ||
    (message ?? "").toLowerCase().includes("page_faqs")
  ) {
    return "Page content needs supabase/migrations/015_storefront.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("intake_fields") ||
    ((message ?? "").toLowerCase().includes("column") &&
      (message ?? "").toLowerCase().includes("intake"))
  ) {
    return "Intake questions need supabase/migrations/016_intake.sql in the Supabase SQL Editor.";
  }
  if ((message ?? "").toLowerCase().includes("client_sessions")) {
    return "Client logins need supabase/migrations/017_portal.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("completed_at") ||
    (message ?? "").toLowerCase().includes("followup_sent_at") ||
    (message ?? "").toLowerCase().includes("balance_reminded_at") ||
    (message ?? "").toLowerCase().includes("client_winbacks")
  ) {
    return "Follow-up mail needs supabase/migrations/018_automations.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("meeting_kind") ||
    (message ?? "").toLowerCase().includes("meeting_url") ||
    (message ?? "").toLowerCase().includes("meeting_passcode") ||
    (message ?? "").toLowerCase().includes("zoom_meeting_id") ||
    (message ?? "").toLowerCase().includes("zoom_refresh_token")
  ) {
    return "Video calls need supabase/migrations/019_meetings.sql in the Supabase SQL Editor.";
  }
  if (
    (message ?? "").toLowerCase().includes("repeat_kind") ||
    (message ?? "").toLowerCase().includes("repeat_count") ||
    (message ?? "").toLowerCase().includes("booking_series") ||
    (message ?? "").toLowerCase().includes("series_id") ||
    (message ?? "").toLowerCase().includes("series_index")
  ) {
    return "Repeating series need supabase/migrations/020_recurring.sql in the Supabase SQL Editor.";
  }
  if (/bookings_active_no_overlap|exclusion constraint/i.test(message ?? "")) {
    return "That time was just taken. Pick another.";
  }
  if ((message ?? "").toLowerCase().includes("hold_token")) {
    return "Checkout holds need supabase/migrations/024_hold_token.sql in the Supabase SQL Editor.";
  }
  if (isMissingSchema(message)) {
    return "Database tables are missing. Run supabase/migrations/001_init.sql in the Supabase SQL Editor, not sqliteonline.";
  }
  return message;
}
