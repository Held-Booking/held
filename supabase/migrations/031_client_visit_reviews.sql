-- Client visit reviews: ask tracking + Data API grants (Supabase Oct 30+).
-- Run after 030_free_pro_pricing.sql.

alter table bookings
  add column if not exists review_asked_at timestamptz;

create index if not exists bookings_review_asked_idx
  on bookings (status, completed_at)
  where status = 'completed' and review_asked_at is null;

grant select on public.visit_reviews to anon;
grant select, insert, update, delete on public.visit_reviews to authenticated;
grant select, insert, update, delete on public.visit_reviews to service_role;
