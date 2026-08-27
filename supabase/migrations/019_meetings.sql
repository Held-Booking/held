-- Video call links for virtual packages. Run after 018.
-- Supabase: Project → SQL Editor → New query → paste → Run.

alter table public.services
  add column if not exists meeting_kind text;

alter table public.bookings
  add column if not exists meeting_url text;

alter table public.bookings
  add column if not exists meeting_passcode text;

alter table public.bookings
  add column if not exists zoom_meeting_id text;

alter table public.profiles
  add column if not exists zoom_refresh_token text;
