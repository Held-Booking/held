-- Per-package intake questions, stored on the booking. Run after 015.
-- Supabase: Project → SQL Editor → New query → paste → Run.

alter table public.services
  add column if not exists intake_fields jsonb not null default '[]'::jsonb;

alter table public.bookings
  add column if not exists intake jsonb not null default '[]'::jsonb;
